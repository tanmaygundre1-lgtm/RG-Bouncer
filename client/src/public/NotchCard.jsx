import { createElement } from 'react';

export function NotchCard({ as: Component = 'div', corners = 'top-left', className = '', children, ...props }) {
  return createElement(Component, { className: `notch-card notch-${corners} ${className}`, ...props }, children);
}
