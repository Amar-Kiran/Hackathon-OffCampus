import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save, Upload } from 'lucide-react';
import { api, extractErrorMessage, uploadCampusFile } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { CampusHeroBanner, LoadingState, PageHeader } from '@/components/shared/Common';
import { Button, Card, Input, Label, Textarea } from '@/components/ui/Primitives';

export function AdminContentPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [uploading, setUploading] = useState(false);

  const contentQuery = useQuery({
    queryKey: ['dashboard-content'],
    queryFn: async () => (await api.get('/admin/dashboard-content')).data.data,
  });

  const [form, setForm] = useState({
    campusName: '',
    tagline: '',
    heroTitle: '',
    heroSubtitle: '',
    heroImageUrl: '/images/campus-hero.jpg',
    tickerMessage: '',
  });

  useEffect(() => {
    if (contentQuery.data) {
      setForm({
        campusName: contentQuery.data.campusName || '',
        tagline: contentQuery.data.tagline || '',
        heroTitle: contentQuery.data.heroTitle || '',
        heroSubtitle: contentQuery.data.heroSubtitle || '',
        heroImageUrl: contentQuery.data.heroImageUrl || '/images/campus-hero.jpg',
        tickerMessage: contentQuery.data.tickerMessage || '',
      });
    }
  }, [contentQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async () => (await api.put('/admin/dashboard-content', form)).data,
    onSuccess: (res) => {
      notify(res.message || 'Dashboard content updated across all role portals!', 'success');
      queryClient.invalidateQueries({ queryKey: ['dashboard-content'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
      queryClient.invalidateQueries({ queryKey: ['student-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
    },
    onError: (err) => notify(extractErrorMessage(err), 'error'),
  });

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const stored = await uploadCampusFile(file, 'banners');
      setForm((prev) => ({ ...prev, heroImageUrl: stored.fileUrl }));
      notify(`Banner uploaded via ${stored.storage}. Click Save to apply.`, 'success');
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    } finally {
      setUploading(false);
    }
  };

  if (contentQuery.isLoading) return <LoadingState message="Loading content settings..." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Content Management"
        description="Customize the campus photograph, tagline, welcome text, and ticker shown across all role dashboards."
        actions={
          <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
            <Save className="h-4 w-4" /> Save & Publish Changes
          </Button>
        }
      />

      {/* Live Preview */}
      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Live Banner Preview</p>
        <CampusHeroBanner
          imageUrl={form.heroImageUrl}
          badge={form.campusName}
          title={form.heroTitle || 'Welcome to Campus360'}
          subtitle={form.heroSubtitle || form.tagline}
          ticker={form.tickerMessage}
        />
      </div>

      <Card className="p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Campus / Institution Name</Label>
            <Input value={form.campusName} onChange={(e) => setForm({ ...form, campusName: e.target.value })} />
          </div>
          <div>
            <Label>Platform Tagline</Label>
            <Input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} />
          </div>
          <div>
            <Label>Hero Title</Label>
            <Input value={form.heroTitle} onChange={(e) => setForm({ ...form, heroTitle: e.target.value })} />
          </div>
          <div>
            <Label>Hero Image URL</Label>
            <Input value={form.heroImageUrl} onChange={(e) => setForm({ ...form, heroImageUrl: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Hero Subtitle</Label>
            <Textarea rows={2} value={form.heroSubtitle} onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label>Dashboard Ticker / Announcement Highlight</Label>
            <Input value={form.tickerMessage} onChange={(e) => setForm({ ...form, tickerMessage: e.target.value })} placeholder="Shown inside the hero banner across portals..." />
          </div>
          <div className="sm:col-span-2">
            <Label>Upload New Campus Photograph</Label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-600 hover:bg-slate-100">
              <Upload className="h-4 w-4 text-navy-700" />
              <span>{uploading ? 'Uploading photograph...' : 'Upload JPEG/PNG/WebP image (Supabase Storage or local dev fallback)'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
            </label>
          </div>
        </div>
      </Card>
    </div>
  );
}
