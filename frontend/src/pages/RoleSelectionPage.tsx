import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  GraduationCap,
  BookOpenCheck,
  ShieldCheck,
  Shield,
  Building2,
  ArrowRight,
  Info,
  QrCode,
  FileCheck2,
  MapPin,
  Megaphone,
} from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api } from '@/services/api';
import { DashboardContent, UserRole } from '@/types';

const ROLES: Array<{
  role: UserRole;
  title: string;
  subtitle: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  features: string[];
}> = [
  {
    role: 'STUDENT',
    title: 'Student',
    subtitle: 'Academic, attendance & campus hub',
    path: '/student',
    icon: GraduationCap,
    accent: 'bg-sky-50 text-sky-700 border-sky-200 group-hover:bg-sky-600 group-hover:text-white',
    features: ['Scan QR attendance', 'Outpass & complaints', 'Marks, exams & campus map'],
  },
  {
    role: 'TEACHER',
    title: 'Teacher',
    subtitle: 'Faculty classroom & grading tools',
    path: '/teacher',
    icon: BookOpenCheck,
    accent: 'bg-indigo-50 text-indigo-700 border-indigo-200 group-hover:bg-indigo-600 group-hover:text-white',
    features: ['60s classroom QR', 'Individual student QR', 'Marks updation & updates'],
  },
  {
    role: 'ADMIN',
    title: 'Admin',
    subtitle: 'Unified platform & records control',
    path: '/admin',
    icon: ShieldCheck,
    accent: 'bg-navy-50 text-navy-900 border-navy-200 group-hover:bg-navy-900 group-hover:text-white',
    features: ['Manage users & structure', 'Complaints & reports', 'Events, exams & banners'],
  },
  {
    role: 'WARDEN',
    title: 'Warden',
    subtitle: 'Hostel approvals & outpass verification',
    path: '/warden',
    icon: Building2,
    accent: 'bg-emerald-50 text-emerald-700 border-emerald-200 group-hover:bg-emerald-600 group-hover:text-white',
    features: ['Approve / reject outpasses', 'Verify digital outpass QR', 'Review hostel complaints'],
  },
  {
    role: 'SECURITY_GUARD',
    title: 'Security Guard',
    subtitle: 'Main gate QR exit & return desk',
    path: '/security-guard',
    icon: Shield,
    accent: 'bg-amber-50 text-amber-700 border-amber-200 group-hover:bg-amber-600 group-hover:text-white',
    features: ['Scan outpass QR codes', 'Confirm exit & return', 'Gate verification history'],
  },
];

export function RoleSelectionPage() {
  const { selectRole } = useRole();
  const navigate = useNavigate();

  const contentQuery = useQuery({
    queryKey: ['dashboard-content'],
    queryFn: async () => (await api.get('/admin/dashboard-content')).data.data as DashboardContent,
    retry: 1,
  });

  const content = contentQuery.data;
  const heroImage = content?.heroImageUrl || '/images/campus-hero.jpg';

  const handleEnter = (role: UserRole, path: string) => {
    selectRole(role);
    navigate(path);
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-white shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-navy-900">
                Campus<span className="text-sky-600">360</span>
              </span>
              <span className="ml-2 hidden rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-semibold text-navy-800 sm:inline-block">
                Core MVP
              </span>
            </div>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Everything on Campus, Connected in One Place.
          </span>
        </div>
      </header>

      {/* Hero Section with Uploaded Campus Photo */}
      <section className="relative overflow-hidden bg-navy-950">
        <img
          src={heroImage}
          alt="Campus360 University Campus"
          className="h-[340px] w-full object-cover object-center opacity-55 sm:h-[400px]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-navy-950/70 via-navy-950/60 to-slate-50" />
        <div className="absolute inset-0 mx-auto flex max-w-7xl flex-col items-center justify-center px-4 text-center sm:px-6 lg:px-8">
          <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
            {content?.campusName || 'Campus360 Institute of Technology'}
          </span>
          <h1 className="max-w-3xl text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Campus360 — Smart Campus Platform
          </h1>
          <p className="mt-3 max-w-2xl text-base font-medium text-slate-100 sm:text-lg">
            {content?.tagline || 'Everything on Campus, Connected in One Place.'}
          </p>
          <p className="mt-2 max-w-xl text-sm text-slate-200/90">
            Select a role below to jump directly into its dashboard and connected workflows.
          </p>
        </div>
      </section>

      {/* Role Selection Cards */}
      <main className="mx-auto -mt-14 max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="relative z-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {ROLES.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.role}
                onClick={() => handleEnter(item.role, item.path)}
                className="group flex flex-col rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-elevated transition-all duration-200 hover:-translate-y-1 hover:border-navy-300 focus:outline-none focus:ring-2 focus:ring-navy-500/40"
              >
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl border transition-colors ${item.accent}`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <h2 className="mt-5 text-xl font-bold text-slate-900">{item.title}</h2>
                <p className="mt-1 text-xs font-medium text-slate-500">{item.subtitle}</p>
                <ul className="mt-4 flex-1 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                  {item.features.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-navy-600" />
                      {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-5 flex items-center justify-between text-sm font-semibold text-navy-900 group-hover:text-sky-700">
                  <span>Enter {item.title} Portal</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Highlight strip */}
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: QrCode, title: 'Smart QR Attendance', desc: '60s classroom tokens & single-use individual QR.' },
            { icon: FileCheck2, title: 'Digital Outpasses', desc: 'Approval workflow with verifiable exit QR.' },
            { icon: Megaphone, title: 'Events & Alerts', desc: 'Live registrations & urgent notices.' },
            { icon: MapPin, title: 'Interactive Campus Guide', desc: 'Leaflet map, directory & campus services.' },
          ].map((h) => {
            const Icon = h.icon;
            return (
              <div key={h.title} className="flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white p-4">
                <div className="rounded-lg bg-navy-50 p-2 text-navy-800">
                  <Icon className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900">{h.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{h.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Honest MVP Demo Notice */}
        <div className="mt-8 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-3 text-xs text-slate-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-navy-700" />
          <p>
            <strong>Demo Role Navigation Notice:</strong> This Core MVP intentionally skips login and registration pages so reviewers can explore all five role portals immediately. Role selection is a <strong>temporary demonstration mechanism</strong> and does <em>not</em> provide authentication or security. The backend architecture is structured for JWT authentication and server-enforced RBAC in the next phase.
          </p>
        </div>
      </main>
    </div>
  );
}
