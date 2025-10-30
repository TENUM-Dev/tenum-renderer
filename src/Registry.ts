import * as React from 'react';
import type { ComponentRegistry, ComponentLibraryMetadata, ComponentMetadata } from './types';

export const presentationalComponentsRegistry: { [k: string]: Record<string, React.ElementType> } = {};

export const webComponentsRegistry: { [k: string]: Record<string, any> } = {};

class DynamicModuleFederationRegistry implements ComponentRegistry {
    private components = new Map<string, ComponentLibraryMetadata>();

    register(libraryName: string, components: ComponentLibraryMetadata): void {
        const existing = this.components.get(libraryName) || {};
        this.components.set(libraryName, { ...existing, ...components });
        console.log(`[Registry] Registered library: ${libraryName}`, Object.keys(components));
    }

    get(libraryName: string, componentName: string): ComponentMetadata | undefined {
        return this.components.get(libraryName)?.[componentName];
    }

    getLibrary(libraryName: string): ComponentLibraryMetadata | undefined {
        return this.components.get(libraryName);
    }

    getAllLibraries(): string[] {
        return Array.from(this.components.keys());
    }
}

if (typeof window !== 'undefined' && !window.__COMPONENT_REGISTRY__) {
    window.__COMPONENT_REGISTRY__ = new DynamicModuleFederationRegistry();
}

export const moduleFederationRegistry = typeof window !== 'undefined' ? window.__COMPONENT_REGISTRY__ : undefined;

export interface ModuleFederationSource {
    name: string;
    url: string;
    module: string;
    libraryName?: string;
}

export const moduleFederationSources: ModuleFederationSource[] = [];

