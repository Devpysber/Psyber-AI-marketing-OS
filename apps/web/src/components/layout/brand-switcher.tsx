'use client';

import { ChevronDown, Palette, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useActiveBrand } from '@/hooks/use-active-brand';
import Link from 'next/link';

export function BrandSwitcher() {
  const { activeBrand, brands, selectBrand, isLoading } = useActiveBrand();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Palette className="h-4 w-4" />
          <span className="hidden sm:inline">
            {isLoading ? 'Loading…' : (activeBrand?.name ?? 'No brand')}
          </span>
          <ChevronDown className="h-4 w-4 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>Brands</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {brands.map((b) => (
          <DropdownMenuItem key={b.id} onClick={() => selectBrand(b.id)}>
            <Palette className="mr-2 h-4 w-4" />
            {b.name}
          </DropdownMenuItem>
        ))}
        {brands.length === 0 ? (
          <DropdownMenuItem disabled>No brands yet</DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/brands">
            <Plus className="mr-2 h-4 w-4" /> Add brand
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
