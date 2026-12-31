interface Props {
  checked: boolean;
  disabled?: boolean;
  ariaLabel: string;
  onChange: (next: boolean) => void;
}

export function FdSwitch({ checked, disabled, ariaLabel, onChange }: Props) {
  return (
    <button
      type="button"
      class={`fd-sw${checked ? ' on' : ''}${disabled ? ' disabled' : ''}`}
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
    >
      <span class="fd-sw-knob" />
    </button>
  );
}
