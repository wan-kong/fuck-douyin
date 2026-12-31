import { iconPath } from './icons';

interface Props {
  name: string;
  size?: number;
  class?: string;
}

export function FdIcon({ name, size = 16, class: className }: Props) {
  return (
    <svg
      class={className ? `fd-ico-svg ${className}` : 'fd-ico-svg'}
      viewBox="0 0 24 24"
      fill="currentColor"
      width={size}
      height={size}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: iconPath(name) }}
    />
  );
}
