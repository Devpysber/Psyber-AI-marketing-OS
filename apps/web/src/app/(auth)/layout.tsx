import type { ReactNode } from 'react';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-muted/40 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center justify-center gap-2">
          <div className="grid h-10 w-10 place-items-center rounded-md bg-primary text-primary-foreground">
            <span className="text-base font-bold">P</span>
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-base font-semibold">Psyber</span>
            <span className="text-xs text-muted-foreground">Marketing OS</span>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
