<script setup lang="ts">
import { computed, onMounted, reactive, ref, useTemplateRef } from 'vue';
import ToggleRow from './ToggleRow.vue';
import FdSwitch from './FdSwitch.vue';
import FdIcon from './FdIcon.vue';
import { config, resetConfig, activeCount } from '@/config/store';
import {
  SCHEMA,
  type ConfigGroup,
  type ConfigItem,
  type ConfigSection,
  type ConfigValue,
  type GroupId,
} from '@/config/schema';
import { isLiveHost } from '@/core/hosts';
import { issues } from '@/core/diagnostics';

defineEmits<{ close: [] }>();

const version = __APP_VERSION__;
const active = ref<GroupId>(isLiveHost(location.hostname) ? 'live' : 'video');
const activeGroup = computed<ConfigGroup>(() => SCHEMA.find((g) => g.id === active.value)!);
const values = computed<Record<string, ConfigValue>>(() => config[active.value]);
const messages = computed(() => Object.values(issues));
const closeButton = useTemplateRef('closeButton');
onMounted(() => closeButton.value?.focus({ preventScroll: true }));

const openSections = reactive<Record<string, boolean>>({});
for (const group of SCHEMA as readonly ConfigGroup[]) {
  for (const section of group.sections ?? []) {
    openSections[`${group.id}:${section.id}`] = section.defaultOpen ?? true;
  }
}

interface SectionBlock {
  section: ConfigSection;
  items: ConfigItem[];
  open: boolean;
  enabledCount: number;
  totalBool: number;
  disabled: boolean;
}

const sectionBlocks = computed<SectionBlock[]>(() => {
  const group = activeGroup.value;
  if (!group.sections?.length) return [];
  const current = values.value;
  return group.sections.map((section) => {
    const items = group.items.filter((item) => item.section === section.id);
    const boolItems = items.filter((item) => item.type !== 'number');
    const enabledCount = boolItems.filter((item) => !item.disabled && current[item.key] === true).length;
    const disabled = Boolean(section.disabledWhen && current[section.disabledWhen] === true);
    return {
      section,
      items,
      open: openSections[`${group.id}:${section.id}`] ?? true,
      enabledCount,
      totalBool: boolItems.length,
      disabled,
    };
  });
});

function toggleSection(sectionId: string) {
  const key = `${active.value}:${sectionId}`;
  openSections[key] = !(openSections[key] ?? true);
}

function toggleChip(item: ConfigItem, disabled: boolean) {
  if (disabled || item.type === 'number') return;
  values.value[item.key] = values.value[item.key] !== true;
}
</script>

<template>
  <div
    class="panel"
    role="dialog"
    aria-label="抖音净化设置"
    @keydown.stop
    @keydown.esc.prevent="$emit('close')"
    @click.stop
    @wheel.stop
  >
    <!-- header -->
    <header class="head">
      <div class="brand">
        <span class="mark" aria-hidden="true">净</span>
        <div class="titles">
          <div class="title">抖音净化</div>
          <div class="sub">{{ activeGroup.subtitle }}</div>
        </div>
      </div>
      <button ref="closeButton" class="close" type="button" aria-label="关闭" @click="$emit('close')">
        <FdIcon name="RiCloseLine" :size="18" />
      </button>
    </header>

    <!-- master switch -->
    <div class="master" :class="{ on: config.enabled }">
      <div class="master-text">
        <span class="master-label">总开关</span>
        <span class="master-hint">{{ config.enabled ? '功能已启用' : '已全部暂停' }}</span>
      </div>
      <FdSwitch v-model="config.enabled" aria-label="总开关" />
    </div>

    <!-- tabs -->
    <nav class="tabs" aria-label="功能分组" :style="{ '--idx': active === 'video' ? 0 : 1 }">
      <span class="indicator" aria-hidden="true" />
      <button
        v-for="g in SCHEMA"
        :key="g.id"
        type="button"
        class="tab"
        :aria-pressed="active === g.id"
        :class="{ active: active === g.id }"
        @click="active = g.id"
      >
        <FdIcon :name="g.icon" :size="16" />
        <span>{{ g.title }}</span>
        <span class="count">{{ activeCount(g.id) }}</span>
      </button>
    </nav>

    <!-- body -->
    <div class="body">
      <div v-if="messages.length" class="issues" role="status">
        <p v-for="message in messages" :key="message">{{ message }}</p>
      </div>
      <transition name="swap" mode="out-in">
        <div v-if="sectionBlocks.length" :key="active" class="sections">
          <section
            v-for="block in sectionBlocks"
            :key="block.section.id"
            class="section"
            :class="{ collapsed: !block.open, muted: block.disabled }"
          >
            <button
              type="button"
              class="sec-head"
              :aria-expanded="block.open"
              @click="toggleSection(block.section.id)"
            >
              <span class="sec-title">{{ block.section.title }}</span>
              <span v-if="block.disabled && block.section.disabledReason" class="sec-note">
                {{ block.section.disabledReason }}
              </span>
              <span
                v-else-if="block.totalBool"
                class="sec-badge"
                :class="{ active: block.enabledCount > 0 }"
              >
                {{ block.enabledCount }}/{{ block.totalBool }}
              </span>
              <FdIcon class="sec-arrow" :class="{ open: block.open }" name="RiArrowDownSLine" :size="15" />
            </button>
            <div v-show="block.open" class="sec-body">
              <div v-if="block.section.layout === 'grid'" class="chip-grid">
                <button
                  v-for="item in block.items"
                  :key="item.key"
                  type="button"
                  class="chip"
                  :class="{
                    on: values[item.key] === true,
                    disabled: !config.enabled || item.disabled || block.disabled,
                  }"
                  :aria-pressed="values[item.key] === true"
                  :disabled="!config.enabled || item.disabled || block.disabled"
                  :title="item.desc"
                  @click="toggleChip(item, !config.enabled || !!item.disabled || block.disabled)"
                >
                  <span class="chip-ico">
                    <FdIcon :name="item.icon" :size="14" />
                  </span>
                  <span class="chip-label">{{ item.shortLabel ?? item.label }}</span>
                  <span class="chip-dot" aria-hidden="true" />
                </button>
              </div>
              <div v-else class="list">
                <ToggleRow
                  v-for="item in block.items"
                  :key="item.key"
                  :item="item"
                  v-model="values[item.key]"
                  :disabled="!config.enabled || item.disabled || block.disabled"
                />
              </div>
            </div>
          </section>
        </div>
        <div v-else :key="active + '-flat'" class="list">
          <ToggleRow
            v-for="item in activeGroup.items"
            :key="item.key"
            :item="item"
            v-model="values[item.key]"
            :disabled="!config.enabled || item.disabled"
          />
        </div>
      </transition>
    </div>

    <!-- footer -->
    <footer class="foot">
      <button class="reset" type="button" @click="resetConfig">
        <FdIcon name="RiRefreshLine" :size="14" />
        <span>恢复默认</span>
      </button>
      <span class="ver">v{{ version }}</span>
    </footer>
  </div>
</template>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  background: var(--fd-bg);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  border: 1px solid var(--fd-border);
  border-radius: var(--fd-radius);
  box-shadow:
    0 0 24px rgba(0, 0, 0, 0.42),
    inset 0 1px 0 rgba(255, 255, 255, 0.05);
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.head, .master, .tabs, .foot {
  flex-shrink: 0;
}

/* header */
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 12px 9px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.mark {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  flex: 0 0 auto;
  border-radius: 8px;
  font-size: 15px;
  font-weight: 700;
  color: #fff;
  background: var(--fd-accent);
  box-shadow: 0 4px 14px -4px var(--fd-accent-glow);
}
.titles {
  min-width: 0;
}
.title {
  font-size: 14px;
  font-weight: 680;
  letter-spacing: 0.02em;
}
.sub {
  font-size: 11px;
  color: var(--fd-text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.close {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  flex: 0 0 auto;
  border-radius: 7px;
  color: var(--fd-text-dim);
  transition: background 0.18s, color 0.18s;
}
.close:hover {
  background: var(--fd-surface-hover);
  color: var(--fd-text);
}

/* master switch */
.master {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 10px 9px;
  padding: 8px 10px;
  border-radius: var(--fd-radius-sm);
  background: var(--fd-surface);
  border: 1px solid var(--fd-border);
  transition: border-color 0.25s;
}
.master.on {
  border-color: rgba(37, 244, 238, 0.28);
}
.master-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.master-label {
  font-size: 12.5px;
  font-weight: 600;
}
.master-hint {
  font-size: 10.5px;
  color: var(--fd-text-faint);
}

/* tabs */
.tabs {
  position: relative;
  display: flex;
  margin: 0 10px;
  padding: 3px;
  gap: 3px;
  border-radius: 10px;
  background: var(--fd-surface);
  border: 1px solid var(--fd-border);
}
.indicator {
  position: absolute;
  top: 3px;
  left: 3px;
  width: calc((100% - 6px - 3px) / 2);
  height: calc(100% - 6px);
  border-radius: 8px;
  background: var(--fd-surface-active);
  border: 1px solid var(--fd-border-strong);
  transform: translateX(calc(var(--idx) * (100% + 3px)));
  transition: transform 0.32s var(--fd-ease);
}
.tab {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  flex: 1;
  padding: 6px 0;
  font-size: 12.5px;
  font-weight: 560;
  color: var(--fd-text-dim);
  transition: color 0.2s;
}
.tab.active {
  color: var(--fd-text);
}
.count {
  display: grid;
  place-items: center;
  min-width: 18px;
  height: 16px;
  padding: 0 4px;
  font-size: 10px;
  font-weight: 600;
  font-feature-settings: 'tnum';
  border-radius: 999px;
  color: var(--fd-text-dim);
  background: var(--fd-surface-active);
}
.tab.active .count {
  color: #0b0b0f;
  background: var(--fd-cyan);
}

/* body */
.body {
  flex: 1 1 auto;
  min-height: 80px;
  margin-top: 8px;
  overflow-y: auto;
  padding: 8px 10px 8px;
  border-top: 1px solid var(--fd-border);
}
.issues {
  margin: 2px 10px 6px;
  color: #ffd296;
  font-size: 11px;
  overflow-wrap: anywhere;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.sections {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.section {
  border-radius: var(--fd-radius-sm);
  border: 1px solid transparent;
  transition: border-color 0.18s;
}
.section.collapsed {
  border-color: var(--fd-border);
  background: var(--fd-surface);
}
.sec-head {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 7px 10px;
  border-radius: var(--fd-radius-sm);
  text-align: left;
  transition: background 0.16s;
}
.sec-head:hover {
  background: var(--fd-surface-hover);
}
.sec-title {
  flex: 1 1 auto;
  font-size: 11.5px;
  font-weight: 620;
  letter-spacing: 0.03em;
  color: var(--fd-text-dim);
}
.section.muted .sec-title {
  color: var(--fd-text-faint);
}
.sec-badge {
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  font-feature-settings: 'tnum';
  color: var(--fd-text-faint);
  background: var(--fd-surface-active);
}
.sec-badge.active {
  color: var(--fd-cyan);
  background: rgba(37, 244, 238, 0.12);
}
.sec-note {
  font-size: 10px;
  color: var(--fd-text-faint);
}
.sec-arrow {
  flex: 0 0 auto;
  color: var(--fd-text-faint);
  transform: rotate(-90deg);
  transition: transform 0.2s var(--fd-ease-out);
}
.sec-arrow.open {
  transform: rotate(0deg);
}
.sec-body {
  padding-top: 2px;
}

.chip-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding: 4px 0 2px;
}
.chip {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 7px 9px;
  border-radius: var(--fd-radius-sm);
  background: var(--fd-surface);
  border: 1px solid var(--fd-border);
  text-align: left;
  transition: background 0.16s, border-color 0.16s, opacity 0.16s;
}
.chip:hover:not(.disabled) {
  background: var(--fd-surface-hover);
  border-color: var(--fd-border-strong);
}
.chip.on {
  background: rgba(37, 244, 238, 0.1);
  border-color: rgba(37, 244, 238, 0.32);
}
.chip.on:hover:not(.disabled) {
  background: rgba(37, 244, 238, 0.16);
  border-color: rgba(37, 244, 238, 0.46);
}
.chip.disabled {
  opacity: 0.42;
  cursor: not-allowed;
}
.chip-ico {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  color: var(--fd-text-dim);
  transition: color 0.16s;
}
.chip.on .chip-ico {
  color: var(--fd-cyan);
}
.chip-label {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12px;
  font-weight: 520;
  color: var(--fd-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.chip-dot {
  width: 6px;
  height: 6px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--fd-border-strong);
  transition: background 0.16s, box-shadow 0.16s;
}
.chip.on .chip-dot {
  background: var(--fd-cyan);
  box-shadow: 0 0 8px var(--fd-accent-glow);
}

.swap-enter-active,
.swap-leave-active {
  transition: opacity 0.18s var(--fd-ease-out), transform 0.18s var(--fd-ease-out);
}
.swap-enter-from {
  opacity: 0;
  transform: translateY(6px);
}
.swap-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

/* footer */
.foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px 10px;
  border-top: 1px solid var(--fd-border);
}
.reset {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 8px;
  font-size: 11.5px;
  font-weight: 540;
  color: var(--fd-text-dim);
  border-radius: 8px;
  transition: background 0.18s, color 0.18s;
}
.reset:hover {
  background: var(--fd-surface-hover);
  color: var(--fd-text);
}
.ver {
  font-size: 10.5px;
  font-feature-settings: 'tnum';
  letter-spacing: 0.04em;
  color: var(--fd-text-faint);
}
</style>
