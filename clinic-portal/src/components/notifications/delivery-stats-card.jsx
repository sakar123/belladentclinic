import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";

const fields = [
  { key: 'totalToSend', label: 'To send' },
  { key: 'successfullySent', label: 'Sent' },
  { key: 'processed', label: 'Processed' },
  { key: 'queued', label: 'Queued' },
  { key: 'failed', label: 'Failed' },
  { key: 'excluded', label: 'Excluded' },
  { key: 'targeted', label: 'Targeted' },
  { key: 'eligible', label: 'Eligible' },
  { key: 'sent', label: 'SMTP accepted' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'opened', label: 'Opened' },
  { key: 'clicked', label: 'Clicked' },
  { key: 'bounced', label: 'Bounced' },
  { key: 'complained', label: 'Complained' },
  { key: 'rejected', label: 'Rejected' },
];

export default function DeliveryStatsCard({ stats }) {
  if (!stats) return null;
  const progress = Number(stats.progressPercent ?? 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Delivery Stats - {stats.status}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="mb-4">
          <div className="mb-1 flex items-center justify-between text-sm">
            <span>{stats.successfullySent ?? 0} sent of {stats.totalToSend ?? stats.eligible ?? 0}</span>
            <span className="text-app-muted">{progress}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-app-bg">
            <div className="h-full rounded-full bg-teal-600" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {fields.map(f => (
            <div key={f.key} className="rounded-md border border-app-border p-3">
              <div className="text-xs text-app-muted">{f.label}</div>
              <div className="text-xl font-semibold">{stats[f.key] ?? 0}</div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
