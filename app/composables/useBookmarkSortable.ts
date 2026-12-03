import type { UseSortableOptions } from '@vueuse/integrations/useSortable'
import { insertNodeAt, removeNode, useSortable } from '@vueuse/integrations/useSortable'
import type { SortableEvent } from 'sortablejs'
import type { MaybeRef, MaybeRefOrGetter } from 'vue'

export interface UseBookmarkSortableOptions extends UseSortableOptions {
  enabled?: MaybeRefOrGetter<boolean>
}

export type SortableTarget = Parameters<typeof useSortable>[0]

/** 还原 SortableJS 移动过的 DOM 节点，把列表渲染权交回给 Vue */
export function restoreSortableDom(event: SortableEvent) {
  if (event.from && event.oldIndex !== undefined) {
    removeNode(event.item)
    insertNodeAt(event.from, event.item, event.oldIndex)
  }
}

export function useBookmarkSortable<T>(
  el: SortableTarget,
  list: MaybeRef<T[]>,
  options: UseBookmarkSortableOptions = {}
) {
  const { enabled = true, ...sortableOptions } = options
  const preferredMotion = usePreferredReducedMotion()

  const controls = useSortable(el, list, {
    animation: preferredMotion.value === 'reduce' ? 0 : 150,
    ghostClass: 'bookmark-sortable-ghost',
    chosenClass: 'bookmark-sortable-chosen',
    dragClass: 'bookmark-sortable-drag',
    fallbackTolerance: 3,
    disabled: !toValue(enabled),
    ...sortableOptions
  })

  watch(
    [() => toValue(el), () => toValue(enabled), preferredMotion],
    ([, isEnabled, motion]) => {
      controls.option('disabled', !isEnabled)
      controls.option('animation', motion === 'reduce' ? 0 : 150)
    },
    { flush: 'post' }
  )

  return controls
}
