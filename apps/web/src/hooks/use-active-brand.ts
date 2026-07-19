'use client';

import { useEffect, useState } from 'react';
import { useBrands } from './use-brands';

const STORAGE_KEY = 'psy.activeBrand';

export function useActiveBrand() {
  const { data: brands, isLoading } = useBrands();
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) setActiveId(stored);
  }, []);

  useEffect(() => {
    if (!brands?.length) return;
    if (activeId && brands.find((b) => b.id === activeId)) return;
    const first = brands[0]!.id;
    setActiveId(first);
    if (typeof window !== 'undefined') window.localStorage.setItem(STORAGE_KEY, first);
  }, [brands, activeId]);

  function selectBrand(id: string) {
    setActiveId(id);
    if (typeof window !== 'undefined') window.localStorage.setItem(STORAGE_KEY, id);
  }

  const activeBrand = brands?.find((b) => b.id === activeId) ?? null;
  return { activeId, activeBrand, brands: brands ?? [], isLoading, selectBrand };
}
