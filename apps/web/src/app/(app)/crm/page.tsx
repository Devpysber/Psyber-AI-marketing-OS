'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/layout/page-header';
import { CreateLeadDialog } from '@/components/crm/lead-form';
import { PipelineBoard } from '@/components/crm/pipeline-board';
import { useActiveBrand } from '@/hooks/use-active-brand';

export default function CrmPage() {
  const { activeId } = useActiveBrand();

  return (
    <div className="space-y-6">
      <PageHeader
        title="CRM"
        description="Pipeline view of every lead, by stage."
        actions={activeId ? <CreateLeadDialog brandId={activeId} /> : null}
      />

      {!activeId ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Select a brand</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Pick a brand from the switcher above to view its pipeline.
            </p>
          </CardContent>
        </Card>
      ) : (
        <PipelineBoard brandId={activeId} />
      )}
    </div>
  );
}
