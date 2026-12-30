import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from './api'
import { productError, productKey } from './adminProducts'
import type { CatalogBrand } from './catalog'

export type AdminBrand = CatalogBrand & { productCount: number }
type Category = {
  id: number
  name: string
  description: string | null
  active: boolean
  parentId: number | null
  slug: string
}
type Entry = { brands: AdminBrand; categories: Category }
type Fields = { name: string; description: string | null; active: boolean }
type Changes = {
  brands: Fields & { logoUrl: string | null }
  categories: Fields & { parentId: number | null }
}

const config = { withCredentials: true, timeout: 30000 }

export function useAdminCatalog<K extends keyof Entry>(kind: K) {
  const client = useQueryClient()
  const path = '/admin/' + kind
  const queryKey = ['admin-catalog', kind]
  const query = useQuery({
    queryKey,
    retry: false,
    queryFn: async ({ signal }) => (await api.get<Entry[K][]>(path, { ...config, signal })).data,
  })

  async function save(id: number, data: Changes[K]) {
    const result = id
      ? await api.put<Entry[K]>(path + '/' + id, data, config)
      : await api.post<Entry[K]>(path, data, config)
    await client.cancelQueries({ queryKey })
    client.setQueryData<Entry[K][]>(queryKey, (rows = []) =>
      id ? rows.map((r) => (r.id === id ? result.data : r)) : [...rows, result.data],
    )
    await client.invalidateQueries({ queryKey: productKey })
  }

  async function remove(id: number) {
    await api.delete(path + '/' + id, config)
    await client.cancelQueries({ queryKey })
    client.setQueryData<Entry[K][]>(queryKey, (rows = []) => rows.filter((r) => r.id !== id))
    await client.invalidateQueries({ queryKey: productKey })
  }

  return {
    entries: query.data ?? [],
    loading: query.isLoading,
    error: query.error ? productError(query.error) : '',
    reload: query.refetch,
    save,
    remove,
  }
}
