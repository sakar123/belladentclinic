import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Table, Thead, Tbody, Tr, Th, Td } from "../ui/table";
import Badge from "../ui/badge";

export default function CampaignPreviewCard({ result }) {
  if (!result) return null;
  const { matchedCount, eligibleCount, excludedCount, exclusions, sample, emailPreview } = result;
  const unresolved = emailPreview?.unresolvedPlaceholders || [];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Preview</CardTitle>
      </CardHeader>
      <CardContent>
        {emailPreview && (
          <div className="mb-5 grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
            <div className="rounded-md border border-app-border p-4">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge variant={unresolved.length ? "yellow" : "green"}>
                  {unresolved.length ? "Needs merge data" : "Ready"}
                </Badge>
                {emailPreview.templateCode && <Badge>{emailPreview.templateCode}</Badge>}
              </div>
              <div className="text-xs text-app-muted">Subject</div>
              <div className="mt-1 text-sm font-semibold">{emailPreview.subject || "No subject"}</div>
              <div className="mt-4 text-xs text-app-muted">Sample recipient</div>
              <div className="mt-1 text-sm">
                {emailPreview.sampleRecipientName || "No matched recipient"}
                {emailPreview.sampleRecipientContact ? ` - ${emailPreview.sampleRecipientContact}` : ""}
              </div>
              {unresolved.length > 0 && (
                <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Missing: {unresolved.join(", ")}
                </div>
              )}
              {emailPreview.text && (
                <pre className="mt-4 max-h-56 overflow-auto whitespace-pre-wrap rounded-md bg-app-bg p-3 text-xs text-app-muted">
                  {emailPreview.text}
                </pre>
              )}
            </div>
            <div className="overflow-hidden rounded-md border border-app-border bg-white">
              <div className="border-b border-app-border bg-app-bg px-3 py-2 text-sm font-medium">HTML Email</div>
              <iframe
                title="Email HTML preview"
                sandbox=""
                className="h-[420px] w-full bg-white"
                srcDoc={emailPreview.html || "<p>No HTML body</p>"}
              />
            </div>
          </div>
        )}
        <div className="grid grid-cols-3 gap-4 mb-4">
          <div className="rounded-md border border-app-border p-3">
            <div className="text-xs text-app-muted">Matched</div>
            <div className="text-xl font-semibold">{matchedCount ?? 0}</div>
          </div>
          <div className="rounded-md border border-app-border p-3">
            <div className="text-xs text-app-muted">Eligible</div>
            <div className="text-xl font-semibold text-teal-700">{eligibleCount ?? 0}</div>
          </div>
          <div className="rounded-md border border-app-border p-3">
            <div className="text-xs text-app-muted">Excluded</div>
            <div className="text-xl font-semibold text-rose-700">{excludedCount ?? 0}</div>
          </div>
        </div>
        {exclusions && (
          <div className="text-xs text-app-muted mb-3">Exclusions: {Object.entries(exclusions).map(([k, v]) => `${k}: ${v}`).join(', ')}</div>
        )}
        {Array.isArray(sample) && sample.length > 0 && (
          <div className="rounded-md border border-app-border overflow-hidden">
            <div className="px-3 py-2 bg-app-bg border-b border-app-border text-sm">Sample</div>
            <Table>
              <Thead>
                <Tr>
                  <Th>Name</Th>
                  <Th>Contact</Th>
                  <Th>Eligible</Th>
                  <Th>Reason</Th>
                </Tr>
              </Thead>
              <Tbody>
                {sample.slice(0, 10).map((s, i) => (
                  <Tr key={i}>
                    <Td>{s.name || '—'}</Td>
                    <Td>{s.contact || s.contactValue || '—'}</Td>
                    <Td>{(s.status || '').toLowerCase() === 'eligible' || s.isEligible ? 'Yes' : 'No'}</Td>
                    <Td>{s.exclusionReason || s.status || '—'}</Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
