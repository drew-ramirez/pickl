export function portal(node: HTMLElement) {
  if (typeof document === 'undefined') return {};

  const placeholder = document.createComment('portal');
  const parent = node.parentNode;

  parent?.insertBefore(placeholder, node);
  document.body.appendChild(node);

  return {
    destroy() {
      if (placeholder.parentNode) {
        placeholder.parentNode.insertBefore(node, placeholder);
        placeholder.remove();
      }
    }
  };
}
