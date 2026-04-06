/**
 * Tests are in https://github.com/stopsopa/telazekah
 */
import * as z from "zod";

/**
 * Walks a treeifyError node and returns a plain object where every field
 * that has at least one error is mapped to its *first* error string.
 * Fields/nodes with no errors are omitted.
 * Objects recurse via `properties`, arrays recurse via `items`.
 *
 * There is no built-in zod method that produces this shape.
 */
type TreeNode = {
  errors: string[];
  properties?: Record<string, TreeNode>;
  items?: TreeNode[];
};

export type Simplified = string | SimplifiedObject | Simplified[];
export interface SimplifiedObject {
  [key: string]: Simplified;
}

function simplifyNode(node: TreeNode): Simplified | undefined {
  // leaf with error → return first message
  if (node.errors.length > 0) {
    return node.errors[0];
  }

  // object node → recurse into each property
  if (node.properties) {
    const out: SimplifiedObject = {};
    for (const [key, child] of Object.entries(node.properties)) {
      const simplified = simplifyNode(child);
      if (simplified !== undefined) {
        out[key] = simplified;
      }
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }

  // array node → recursively simplify each element
  if (node.items) {
    return node.items.map((item) => {
      const res = simplifyNode(item);
      return res === undefined ? {} : res;
    });
  }

  return undefined;
}

export function simplifyErrors(error: z.ZodError): Simplified | undefined {
  const tree = z.treeifyError(error) as unknown as TreeNode;
  return simplifyNode(tree);
}
