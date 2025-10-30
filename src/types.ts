import * as React from 'react';

export interface ComponentMetadata {
    tag?: string;
    tagName?: string;
    scriptUrl?: string;
    eventMap?: Record<string, string>;
    component?: React.ElementType;
}

export interface ComponentLibraryMetadata {
    [componentName: string]: ComponentMetadata;
}

export interface ComponentRegistry {
    register(libraryName: string, components: ComponentLibraryMetadata): void;
    get(libraryName: string, componentName: string): ComponentMetadata | undefined;
    getLibrary(libraryName: string): ComponentLibraryMetadata | undefined;
    getAllLibraries(): string[];
}

declare global {
    interface Window {
        __COMPONENT_REGISTRY__?: ComponentRegistry;
    }
}

