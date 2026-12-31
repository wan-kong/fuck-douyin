import type { CSSProperties } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  SCHEMA,
  type ConfigGroup,
  type ConfigItem,
  type ConfigValue,
  type GroupId,
} from '@/config/schema';
import { activeCount, config, resetConfig } from '@/config/store';
import { issuesSignal } from '@/core/diagnostics';
import { isLiveHost } from '@/core/hosts';
import { FdIcon } from './FdIcon';
import { FdSwitch } from './FdSwitch';
import { ToggleRow } from './ToggleRow';

interface Props {
  style: CSSProperties;
  onClose: () => void;
}

const GROUPS = SCHEMA as readonly ConfigGroup[];

function initialOpenSections(): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const group of GROUPS) {
    for (const section of group.sections ?? []) {
      map[`${group.id}:${section.id}`] = section.defaultOpen ?? true;
    }
  }
  return map;
}

export function ConfigPanel({ style, onClose }: Props) {
  const [active, setActive] = useState<GroupId>(() => (isLiveHost(location.hostname) ? 'live' : 'video'));
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(initialOpenSections);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus({ preventScroll: true });
  }, []);

  const activeGroup = GROUPS.find((g) => g.id === active)!;
  const values = config[active] as Record<string, ConfigValue>;
  const messages = Object.values(issuesSignal.value);
  const activeIndex = GROUPS.findIndex((g) => g.id === active);

  function switchTab(id: GroupId) {
    if (id === active) return;
    setActive(id);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }

  function toggleSection(sectionId: string) {
    const key = `${active}:${sectionId}`;
    setOpenSections((prev) => ({ ...prev, [key]: !(prev[key] ?? true) }));
  }

  function setItemValue(item: ConfigItem, next: ConfigValue) {
    values[item.key] = next;
  }

  return (
    <div
      id="fd-settings"
      class="fd-panel"
      role="dialog"
      aria-label="抖音净化设置"
      style={style}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
      onClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
    >
      <header class="fd-head">
        <div class="fd-brand">
          <span class="fd-mark" aria-hidden="true">净</span>
          <div class="fd-titles">
            <div class="fd-title">抖音净化</div>
            <div class="fd-sub">{activeGroup.subtitle}</div>
          </div>
        </div>
        <button
          ref={closeButtonRef}
          class="fd-close"
          type="button"
          aria-label="关闭"
          onClick={onClose}
        >
          <FdIcon name="RiCloseLine" size={18} />
        </button>
      </header>

      <div class={`fd-master${config.enabled ? ' on' : ''}`}>
        <div class="fd-master-text">
          <span class="fd-master-label">总开关</span>
          <span class="fd-master-hint">{config.enabled ? '功能已启用' : '已全部暂停'}</span>
        </div>
        <FdSwitch
          checked={config.enabled}
          ariaLabel="总开关"
          onChange={(next) => { config.enabled = next; }}
        />
      </div>

      <nav class="fd-tabs" aria-label="功能分组" style={{ '--idx': activeIndex } as CSSProperties}>
        <span class="fd-tab-indicator" aria-hidden="true" />
        {GROUPS.map((g) => (
          <button
            key={g.id}
            type="button"
            class={`fd-tab${active === g.id ? ' active' : ''}`}
            aria-pressed={active === g.id}
            onClick={() => switchTab(g.id)}
          >
            <FdIcon name={g.icon} size={16} />
            <span>{g.title}</span>
            <span class="fd-tab-count">{activeCount(g.id)}</span>
          </button>
        ))}
      </nav>

      <div ref={bodyRef} class="fd-body">
        {messages.length > 0 && (
          <div class="fd-issues" role="status">
            {messages.map((message) => <p key={message}>{message}</p>)}
          </div>
        )}

        {activeGroup.sections?.length ? (
          <div class="fd-sections">
            {activeGroup.sections.map((section) => {
              const items = activeGroup.items.filter((item) => item.section === section.id);
              const boolItems = items.filter((item) => item.type !== 'number');
              const enabledCount = boolItems.filter((item) => !item.disabled && values[item.key] === true).length;
              const open = openSections[`${active}:${section.id}`] ?? true;
              const sectionDisabled = Boolean(section.disabledWhen && values[section.disabledWhen] === true);

              return (
                <section
                  key={section.id}
                  class={`fd-section${open ? '' : ' collapsed'}${sectionDisabled ? ' muted' : ''}`}
                >
                  <button
                    type="button"
                    class="fd-sec-head"
                    aria-expanded={open}
                    onClick={() => toggleSection(section.id)}
                  >
                    <span class="fd-sec-title">{section.title}</span>
                    {sectionDisabled && section.disabledReason ? (
                      <span class="fd-sec-note">{section.disabledReason}</span>
                    ) : boolItems.length > 0 ? (
                      <span class={`fd-sec-badge${enabledCount > 0 ? ' active' : ''}`}>
                        {enabledCount}/{boolItems.length}
                      </span>
                    ) : null}
                    <FdIcon
                      class={`fd-sec-arrow${open ? ' open' : ''}`}
                      name="RiArrowDownSLine"
                      size={15}
                    />
                  </button>

                  {open && (
                    <div class="fd-sec-body">
                      {section.layout === 'grid' ? (
                        <div class="fd-chip-grid">
                          {items.map((item) => {
                            const on = values[item.key] === true;
                            const itemDisabled = !config.enabled || !!item.disabled || sectionDisabled;
                            return (
                              <button
                                key={item.key}
                                type="button"
                                class={`fd-chip${on ? ' on' : ''}${itemDisabled ? ' disabled' : ''}`}
                                aria-pressed={on}
                                disabled={itemDisabled}
                                title={item.desc}
                                onClick={() => !itemDisabled && setItemValue(item, !on)}
                              >
                                <span class="fd-chip-ico">
                                  <FdIcon name={item.icon} size={14} />
                                </span>
                                <span class="fd-chip-label">{item.shortLabel ?? item.label}</span>
                                <span class="fd-chip-dot" aria-hidden="true" />
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div class="fd-list">
                          {items.map((item) => (
                            <ToggleRow
                              key={item.key}
                              item={item}
                              value={values[item.key]}
                              disabled={!config.enabled || !!item.disabled || sectionDisabled}
                              onChange={(next) => setItemValue(item, next)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div class="fd-list">
            {activeGroup.items.map((item) => (
              <ToggleRow
                key={item.key}
                item={item}
                value={values[item.key]}
                disabled={!config.enabled || !!item.disabled}
                onChange={(next) => setItemValue(item, next)}
              />
            ))}
          </div>
        )}
      </div>

      <footer class="fd-foot">
        <button class="fd-reset" type="button" onClick={resetConfig}>
          <FdIcon name="RiRefreshLine" size={14} />
          <span>恢复默认</span>
        </button>
        <span class="fd-ver">v{__APP_VERSION__}</span>
      </footer>
    </div>
  );
}
