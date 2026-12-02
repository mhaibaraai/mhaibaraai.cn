<script setup lang="ts">
const navigation = useDocsNavigation()

const { data: notes } = await useAsyncData('home-latest', () =>
  queryCollection('docs')
    .where('path', 'NOT LIKE', '%/.navigation')
    .select('path', 'stem', 'title', 'description', 'meta')
    .all(), {
  transform: data => sortNotesByDate(data).slice(0, 5)
})

const { data: projects } = await useAsyncData('home-projects', () => queryCollection('projects').first(), {
  transform: data => data?.items.filter(item => item.featured) ?? []
})

const { data: now } = await useAsyncData('home-now', () =>
  queryCollection('now').select('description', 'date', 'path').first()
)

const latest = computed(() => (notes.value ?? []).map(({ meta, ...note }) => ({
  ...note,
  date: noteDate({ meta }),
  section: findSectionTitle(navigation.value, note.path)
})))

const sections = computed(() => toNoteSections(navigation.value))
const marquee = computed(() => sections.value.map(section => section.title).concat(['书签', '配置中心', 'Dotfiles', 'Uses', 'Now']))

const site = useSiteConfig()

useSeoMeta({
  titleTemplate: '%s',
  title: `${site.name} — 工程笔记、开源与个人索引`,
  description: 'YiXuan 的个人站与数字索引。收录 Nuxt 工程、部署运维、平台集成与开发工具手记，以及 Movk 开源项目、常用书签、配置模板与日常记录。'
})
</script>

<template>
  <div>
    <HomeCover :lines="latest.slice(0, 5)" />
    <HomeMarquee :items="marquee" />
    <HomeLatest :notes="latest.slice(0, 4)" />
    <HomeSections :sections="sections" />
    <HomeProjects :projects="projects ?? []" />
    <HomeToolbox :now="now ?? undefined" />
  </div>
</template>
