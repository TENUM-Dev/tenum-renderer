import { v4 as uuid } from 'uuid';
import React, { JSXElementConstructor } from "react";
import {
    presentationalComponentsRegistry,
    webComponentsRegistry,
    moduleFederationRegistry,
    moduleFederationSources,
    type ModuleFederationSource
} from "./Registry";
import { type NodeData, type JsNodeTree } from "./types";

const separateEventHandlers = (props: Record<string, any>): {
    eventHandlers: Record<string, Function>,
    otherProps: Record<string, any>
} => {
    return Object.entries(props).reduce<{
        eventHandlers: Record<string, Function>;
        otherProps: Record<string, any>;
    }>((acc, [key, value]) => {
        if (key.startsWith('on') && typeof value === 'function') {
            acc.eventHandlers[key] = value;
        } else {
            acc.otherProps[key] = value;
        }
        return acc;
    }, { eventHandlers: {}, otherProps: {} });
};

const convertBooleanPropsToStrings = (props: Record<string, any>): Record<string, any> => {
    const converted: Record<string, any> = {};
    for (const [key, value] of Object.entries(props)) {
        if (typeof value === 'boolean') {
            converted[key] = String(value);
        } else {
            converted[key] = value;
        }
    }
    return converted;
};

const attachEventListeners = (
    element: HTMLElement,
    handlers: Record<string, Function>,
    eventMap: Record<string, string>,
    trackedHandlers: Array<{ event: string, handler: EventListener }>
): void => {
    Object.entries(handlers).forEach(([propName, callback]) => {
        const eventName = eventMap[propName];

        if (!eventName) {
            console.warn(`Missing event mapping for "${propName}". Available:`, Object.keys(eventMap));
            return;
        }

        const handler = ((e: CustomEvent) => callback(e.detail)) as EventListener;
        element.addEventListener(eventName, handler);
        trackedHandlers.push({ event: eventName, handler });
    });
};

export function getDescendants(
    nodes: Record<string, NodeData>,
    id: string,
    deep = false,
    includeOnly: 'nodes' | 'linkedNodes' = 'nodes'
): string[] {
    function appendChildNode(id: string, descendants: string[] = [], depth = 0) {
        if (deep || (!deep && depth === 0)) {
            const node = nodes[id] as NodeData;

            if (!node) {
                return descendants;
            }

            if (includeOnly !== 'nodes') {
                // Include linkedNodes if any
                const linkedNodes = node.linkedNodes ?? {};

                Object.entries(linkedNodes).forEach(([nodeId]) => {
                    descendants.push(nodeId);
                    descendants = appendChildNode(nodeId, descendants, depth + 1);
                });
            }

            if (includeOnly !== 'linkedNodes') {
                const childNodes = node?.nodes ?? {};

                if (childNodes) {
                    Object.entries(childNodes).forEach(([key, nodeId]) => {
                        descendants.push(nodeId as string);
                        descendants = appendChildNode(nodeId as string, descendants, depth + 1);
                    });
                }
            }

            return descendants;
        }
        return descendants;
    }
    return appendChildNode(id);
}

export const renderNode = (
    nodes: Record<string, NodeData>,
    nodeId: string,
    dynamicRenderer?: (name: string) => React.ReactElement | null
): React.ReactElement => {
    console.log('[renderNode] Called with nodeId:', nodeId, 'node:', nodes[nodeId]);
    try {
        const node = nodes[nodeId];

        if (node?.type) {
            console.log('[renderNode] Node type:', node.type, 'props:', node.props);
        }
        if (!node) {
            throw new Error(`Could not find node with id ${nodeId}`);
        }
        if (dynamicRenderer) {
            const resolvedComponent = dynamicRenderer(node.type);
            if (resolvedComponent) {
                return resolvedComponent;
            }
        }

        const componentCompositeName = node.type.split("::");
        const libraryName = componentCompositeName[0];
        const componentName = componentCompositeName[1];

        let resolvedComponent: any = null;
        let registryType: 'presentational' | 'webComponent' | 'moduleFederation' | null = null;
        let moduleFederationSource: ModuleFederationSource | null = null;

        if (presentationalComponentsRegistry[libraryName]?.[componentName]) {
            registryType = 'presentational';
            resolvedComponent = presentationalComponentsRegistry[libraryName][componentName];
        }
        else if (webComponentsRegistry[libraryName]?.[componentName]) {
            registryType = 'webComponent';
            resolvedComponent = webComponentsRegistry[libraryName][componentName];
        }
        else if (moduleFederationRegistry) {
            const componentMetadata = moduleFederationRegistry.get(libraryName, componentName);
            if (componentMetadata) {
                registryType = 'moduleFederation';
                resolvedComponent = componentMetadata;

                moduleFederationSource = moduleFederationSources.find(
                    source => (source.libraryName || source.name) === libraryName
                ) || null;

                if (!moduleFederationSource) {
                    throw new Error(
                        `Component ${node.type} found in registry but no configuration found for library ${libraryName}. ` +
                        `Make sure the library is in moduleFederationSources in Registry.ts`
                    );
                }
            }
        }

        if (!resolvedComponent) {
            throw new Error(`Could not find component with name ${node.type} in any registry`);
        }

        const descendants = getDescendants(nodes, nodeId);
        const children = descendants.map((descendant) =>
            renderNode(nodes, descendant, dynamicRenderer)
        );

        if (registryType === 'presentational') {
            return React.createElement(
                resolvedComponent,
                {
                    ...node.props,
                    id: nodeId,
                    key: nodeId || uuid(),
                },
                children.length ? children : null
            );
        }
        else if (registryType === 'webComponent') {
            const { tagName, scriptUrl, eventMap = {} } = resolvedComponent;
            const { eventHandlers: handlers, otherProps } = separateEventHandlers(node.props ?? {});
            // Convert boolean props to strings so React doesn't omit false values
            const stringifiedProps = convertBooleanPropsToStrings(otherProps);

            setTimeout(() => loadScript(scriptUrl).catch(console.error), 0);

            let elementRef: HTMLElement | null = null;
            const trackedHandlers: Array<{ event: string, handler: EventListener }> = [];

            return React.createElement(tagName, {
                ...stringifiedProps,
                id: nodeId,
                key: nodeId || uuid(),
                ref: (element: HTMLElement | null) => {
                    if (elementRef) {
                        trackedHandlers.forEach(({ event, handler }) =>
                            elementRef!.removeEventListener(event, handler)
                        );
                        trackedHandlers.length = 0;
                    }

                    if (element) {
                        elementRef = element;
                        attachEventListeners(element, handlers, eventMap, trackedHandlers);
                    }
                }
            }, children.length ? children : null);
        }
        else if (registryType === 'moduleFederation') {
            const { tag, eventMap = {} } = resolvedComponent;
            const { eventHandlers: handlers, otherProps } = separateEventHandlers(node.props ?? {});
            // Convert boolean props to strings so React doesn't omit false values
            const stringifiedProps = convertBooleanPropsToStrings(otherProps);

            if (tag === 'chakra-collapse') {
                console.log('[Rendering] Collapse props:', {
                    original: otherProps,
                    stringified: stringifiedProps
                });
            }

            if (moduleFederationSource) {
                loadModuleFederation({
                    tag,
                    name: moduleFederationSource.name,
                    url: moduleFederationSource.url,
                    module: moduleFederationSource.module
                }).catch(console.error);
            }

            let elementRef: HTMLElement | null = null;
            const trackedHandlers: Array<{ event: string, handler: EventListener }> = [];

            return React.createElement(tag, {
                id: nodeId,
                key: nodeId || uuid(),
                ref: (element: HTMLElement | null) => {
                    if (elementRef) {
                        trackedHandlers.forEach(({ event, handler }) =>
                            elementRef!.removeEventListener(event, handler)
                        );
                        trackedHandlers.length = 0;
                    }

                    if (element) {
                        elementRef = element;

                        Object.entries(stringifiedProps).forEach(([key, value]) => {
                            if (value != null) {
                                element.setAttribute(key.toLowerCase(), String(value));
                            }
                        });

                        attachEventListeners(element, handlers, eventMap, trackedHandlers);
                    }
                }
            }, children.length ? children : null);
        }
        else {
            throw new Error(`Unknown registry type: ${registryType}`);
        }
    } catch (e: any) {
        console.error("Error while rendering node " + nodeId, e);
        return React.createElement("div", {}, e.message);
    }
};

const resolveComponent = (libraryName: string, componentName: string) => {
    const library = presentationalComponentsRegistry[libraryName];
    if (!library)
        throw new Error(`Could not find UI library with name ${libraryName}`);

    const resolvedComponent = library[componentName];
    if (!resolvedComponent)
        throw new Error(`Could not find component with name ${componentName}`);

    return resolvedComponent;
};

const loadScript = async (url: string): Promise<void> => {
    if (document.querySelector(`script[src="${url}"]`)) return;

    const script = document.createElement('script');
    script.src = url;
    document.head.appendChild(script);

    return new Promise((resolve, reject) => {
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Failed to load: ${url}`));
    });
};

const moduleFederationCache = new Map<string, Promise<void>>();

const loadModuleFederation = async (config: {
    tag: string,
    name: string,
    url: string,
    module: string
}): Promise<void> => {
    const cacheKey = `${config.name}:${config.url}`;

    if (moduleFederationCache.has(cacheKey)) {
        return moduleFederationCache.get(cacheKey);
    }

    const loadPromise = (async () => {
        if (!(window as any)[config.name]) {
            await loadScript(config.url);
        }

        const container = (window as any)[config.name];
        if (!container) {
            throw new Error(`Module federation container "${config.name}" not found after loading ${config.url}`);
        }

        if (container.init && !container.__initialized) {
            await container.init({});
            container.__initialized = true;
        }

        if (container.get) {
            const factory = await container.get(config.module);
            const module = factory();
            if (module?.register) module.register();
        }
    })();

    moduleFederationCache.set(cacheKey, loadPromise);

    return loadPromise;
};

const sanitizeChildren = (props: Record<string, any>): Record<string, any> => {
    if (typeof props.children === 'object' && !Array.isArray(props.children) && props.children !== null) {
        props.children = React.isValidElement(props.children) ? props.children : null;
    }
    return props;
};

const parseType = (type: string): [string, string] => {
    const [libraryName, componentName] = type.split("::");
    if (!libraryName || !componentName)
        throw new Error(`Invalid format "${type}". Expected format: "LibraryName::ComponentName".`);

    return [libraryName, componentName];
};

export const createComponent = async (
    type: string,
    props: Record<string, any> = {},
    dynamicRenderer?: (name: string) => Promise<JSXElementConstructor<any> | null>
): Promise<React.ReactElement> => {
    try {
        let resolvedComponent
        if (dynamicRenderer) {
            resolvedComponent = await dynamicRenderer(type);
        }
        if (!resolvedComponent) {
            const [libraryName, componentName] = parseType(type);
            resolvedComponent = resolveComponent(libraryName, componentName);
        }
        if (!resolvedComponent) {
            throw new Error(`Could not find component with type ${type}`);
        }
        const sanitizedProps = sanitizeChildren(props);
        return React.createElement(resolvedComponent, { ...sanitizedProps, key: props.key });
    } catch (error: any) {
        console.error('Error in createComponent:', error.message);
        return React.createElement("div", {}, error.message);
    }
};

export const generateJSX = (
    nodeTree: JsNodeTree
) => {
    console.log('[generateJSX] Called with nodeTree:', nodeTree);
    return renderNode(nodeTree, "root");
};

