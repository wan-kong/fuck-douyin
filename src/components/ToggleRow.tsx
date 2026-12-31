import { normalizeValue, type ConfigItem, type ConfigValue } from '@/config/schema';
import { FdIcon } from './FdIcon';
import { FdSwitch } from './FdSwitch';

interface Props {
  item: ConfigItem;
  value: ConfigValue;
  disabled?: boolean;
  onChange: (next: ConfigValue) => void;
}

export function ToggleRow({ item, value, disabled, onChange }: Props) {
  const isNumber = item.type === 'number';
  const on = value === true;

  function toggle() {
    if (disabled || isNumber) return;
    onChange(!on);
  }

  function updateNumber(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const next = Number.isFinite(input.valueAsNumber)
      ? normalizeValue(item, input.valueAsNumber)
      : value;
    input.value = String(next);
    onChange(next);
  }

  return (
    <div
      class={`fd-row${on ? ' on' : ''}${disabled ? ' disabled' : ''}${isNumber ? ' numeric' : ''}`}
      onClick={toggle}
    >
      <span class="fd-row-ico">
        <FdIcon name={item.icon} size={16} />
      </span>
      <span class="fd-row-text">
        <span class="fd-row-label">{item.label}</span>
        <span class="fd-row-desc">{item.disabledReason ?? item.desc}</span>
      </span>
      {!isNumber ? (
        <FdSwitch
          checked={on}
          disabled={disabled}
          ariaLabel={item.label}
          onChange={onChange}
        />
      ) : (
        <label class="fd-num-wrap" onClick={(e) => e.stopPropagation()}>
          <input
            class="fd-num"
            type="number"
            aria-label={item.label}
            value={String(value)}
            min={item.min}
            max={item.max}
            step={item.step}
            disabled={disabled}
            onChange={updateNumber}
          />
          {item.unit && <span class="fd-unit">{item.unit}</span>}
        </label>
      )}
    </div>
  );
}
