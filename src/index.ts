export { generateJSX, renderNode, getDescendants, createComponent } from './Rendering';
export {
    presentationalComponentsRegistry,
    webComponentsRegistry,
    moduleFederationRegistry,
    moduleFederationSources
} from './Registry';
export type { ModuleFederationSource } from './Registry';
export type { NodeData, JsNodeTree } from './types';

console.log('[Tenum Renderer] Module Federation remote loaded successfully');
