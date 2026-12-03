<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { BookmarksStorageMode } from '~/composables/useBookmarksManager'

const props = defineProps<{
  editMode: boolean
  storageMode: BookmarksStorageMode
  isOwner: boolean
  loggedIn: boolean
  userLogin?: string
  oauthConfigured: boolean | null
  compact?: boolean
}>()

const emit = defineEmits<{
  enterEdit: []
  exitEdit: []
  addItem: []
  manageCategories: []
  loginGithub: []
  logout: []
}>()

const modeLabel = computed(() => {
  if (props.storageMode === 'cloud') return '云端同步'
  if (props.storageMode === 'local') return '本地自定义'
  return '只读'
})

const modeColor = computed(() => {
  if (props.storageMode === 'cloud') return 'success'
  if (props.storageMode === 'local') return 'primary'
  return 'neutral'
})

const menuItems = computed<DropdownMenuItem[][]>(() => {
  const accountGroup: DropdownMenuItem[] = []

  if (props.loggedIn) {
    accountGroup.push({
      label: props.isOwner ? `站长 @${props.userLogin}` : `访客 @${props.userLogin}`,
      icon: 'i-simple-icons-github',
      disabled: true
    })
    accountGroup.push({
      label: '退出登录',
      icon: 'i-lucide-log-out',
      onSelect: () => emit('logout')
    })
  } else if (props.oauthConfigured !== false) {
    accountGroup.push({
      label: 'GitHub 站长登录',
      icon: 'i-simple-icons-github',
      onSelect: () => emit('loginGithub')
    })
  }

  return [
    [
      {
        label: props.editMode ? '退出编辑模式' : '开启编辑模式',
        icon: props.editMode ? 'i-lucide-check' : 'i-lucide-square-pen',
        onSelect: () => (props.editMode ? emit('exitEdit') : emit('enterEdit'))
      },
      {
        label: '新增书签',
        icon: 'i-lucide-bookmark-plus',
        onSelect: () => emit('addItem')
      },
      {
        label: '管理分类与备份',
        icon: 'i-lucide-sliders-horizontal',
        onSelect: () => emit('manageCategories')
      }
    ],
    accountGroup
  ].filter(group => group.length > 0)
})
</script>

<template>
  <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
    <template v-if="editMode">
      <UBadge
        :color="modeColor"
        variant="soft"
        :size="compact ? 'xs' : 'sm'"
        :icon="storageMode === 'cloud' ? 'i-lucide-cloud' : 'i-lucide-hard-drive'"
        class="shrink-0 whitespace-nowrap"
      >
        {{ modeLabel }}
      </UBadge>

      <UButton
        size="sm"
        color="primary"
        icon="i-lucide-plus"
        aria-label="新增书签"
        class="shrink-0 whitespace-nowrap"
        @click="emit('addItem')"
      >
        新增<span v-if="!compact" class="hidden sm:inline">书签</span>
      </UButton>

      <UButton
        size="sm"
        color="neutral"
        variant="outline"
        icon="i-lucide-sliders-horizontal"
        aria-label="管理分类"
        class="shrink-0 whitespace-nowrap"
        @click="emit('manageCategories')"
      >
        <span v-if="!compact" class="hidden sm:inline">管理</span>分类
      </UButton>

      <UButton
        size="sm"
        color="neutral"
        variant="ghost"
        icon="i-lucide-check"
        class="shrink-0 whitespace-nowrap"
        @click="emit('exitEdit')"
      >
        完成
      </UButton>
    </template>

    <template v-else>
      <UBadge
        v-if="storageMode !== 'readonly'"
        :color="modeColor"
        variant="soft"
        size="xs"
        class="shrink-0 whitespace-nowrap"
      >
        {{ modeLabel }}
      </UBadge>

      <UButton
        v-if="!compact"
        size="sm"
        color="neutral"
        variant="ghost"
        icon="i-lucide-square-pen"
        class="shrink-0 whitespace-nowrap"
        @click="emit('enterEdit')"
      >
        编辑书签
      </UButton>

      <UDropdownMenu :items="menuItems" :content="{ align: 'end' }">
        <UButton
          size="sm"
          color="neutral"
          variant="ghost"
          :icon="compact ? 'i-lucide-sliders-horizontal' : 'i-lucide-ellipsis'"
          class="shrink-0"
          aria-label="管理书签"
        />
      </UDropdownMenu>
    </template>
  </div>
</template>
