export function NotchCard({ as: Tag = 'div', corners = 'top-left', className = '', children, ...props }) {
  return <Tag className={`notch-card notch-${corners} ${className}`} {...props}>{children}</Tag>;
}
