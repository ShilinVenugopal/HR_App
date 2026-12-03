import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Pencil, Ban, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { GstHead, GstHeadCategory, GstHeadInput, GstRegistration, GstRegistrationInput, GstTaxType, gstSettingsApi } from '../api/modules';
import { PageHeader } from '../components/common/PageHeader';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { apiErrorMessage } from '../api/client';

const TAX_TYPE_OPTIONS: GstTaxType[] = ['CGST', 'SGST', 'IGST', 'CESS'];
const CATEGORY_OPTIONS: GstHeadCategory[] = ['INPUT', 'OUTPUT'];

const emptyRegistrationForm = {
  gstin: '',
  legalName: '',
  tradeName: '',
  stateName: '',
  stateCode: '',
  isDefault: false,
  active: true,
};

const emptyHeadForm = {
  name: '',
  description: '',
  category: '' as GstHeadCategory | '',
  taxType: '' as GstTaxType | '',
};

type Tab = 'registrations' | 'heads';

export default function GstSettings() {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>('registrations');

  const canViewRegistrations = can('GST_SETTINGS', 'view');
  const canViewHeads = can('GST_HEADS', 'view');

  if (!canViewRegistrations && !canViewHeads) {
    return <div className="card p-8 text-center text-sm text-slate-500 dark:text-slate-400">You do not have access to GST Settings.</div>;
  }

  return (
    <div>
      <PageHeader title="GST Settings" description="Manage GST registrations and GST heads used across the GST Management module" />

      <div className="mb-4 flex gap-2 border-b border-slate-200 dark:border-slate-800">
        {canViewRegistrations && (
          <button
            className={`px-4 py-2 text-sm font-medium ${tab === 'registrations' ? 'border-b-2 border-brand-600 text-brand-600' : 'text-slate-500'}`}
            onClick={() => setTab('registrations')}
          >
            GST Registrations
          </button>
        )}
        {canViewHeads && (
          <button
            className={`px-4 py-2 text-sm font-medium ${tab === 'heads' ? 'border-b-2 border-brand-600 text-brand-600' : 'text-slate-500'}`}
            onClick={() => setTab('heads')}
          >
            GST Heads
          </button>
        )}
      </div>

      {tab === 'registrations' && canViewRegistrations && <RegistrationsTab />}
      {tab === 'heads' && canViewHeads && <HeadsTab />}
    </div>
  );
}

function RegistrationsTab() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GstRegistration | null>(null);
  const [form, setForm] = useState(emptyRegistrationForm);

  const { data, isLoading } = useQuery({ queryKey: ['gst-registrations'], queryFn: () => gstSettingsApi.listRegistrations() });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyRegistrationForm);
    setModalOpen(true);
  };

  const openEdit = (row: GstRegistration) => {
    setEditing(row);
    setForm({
      gstin: row.gstin,
      legalName: row.legalName,
      tradeName: row.tradeName ?? '',
      stateName: row.stateName,
      stateCode: row.stateCode,
      isDefault: row.isDefault,
      active: row.active,
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: GstRegistrationInput = {
        gstin: form.gstin.trim().toUpperCase(),
        legalName: form.legalName.trim(),
        tradeName: form.tradeName.trim() || undefined,
        stateName: form.stateName.trim(),
        stateCode: form.stateCode.trim(),
        isDefault: form.isDefault,
        active: form.active,
      };
      return editing ? gstSettingsApi.updateRegistration(editing.id, payload) : gstSettingsApi.createRegistration(payload);
    },
    onSuccess: () => {
      toast.success('GST registration saved');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['gst-registrations'] });
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const validateAndSave = () => {
    if (!form.gstin.trim() || form.gstin.trim().length !== 15) {
      toast.error('GSTIN is mandatory and must be 15 characters.');
      return;
    }
    if (!form.legalName.trim() || !form.stateName.trim() || !form.stateCode.trim()) {
      toast.error('Legal Name, State and State Code are mandatory.');
      return;
    }
    saveMutation.mutate();
  };

  const canEdit = can('GST_SETTINGS', editing ? 'edit' : 'add');

  return (
    <div>
      {can('GST_SETTINGS', 'add') && (
        <div className="mb-4 flex justify-end">
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={16} /> Add GST Registration
          </button>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">GSTIN</th>
                <th className="px-4 py-2.5">Legal Name</th>
                <th className="px-4 py-2.5">Trade Name</th>
                <th className="px-4 py-2.5">State</th>
                <th className="px-4 py-2.5">Default</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : (data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    No GST registrations yet.
                  </td>
                </tr>
              ) : (
                (data ?? []).map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-2.5 font-mono">{row.gstin}</td>
                    <td className="px-4 py-2.5 font-medium">{row.legalName}</td>
                    <td className="px-4 py-2.5">{row.tradeName ?? '—'}</td>
                    <td className="px-4 py-2.5">
                      {row.stateName} ({row.stateCode})
                    </td>
                    <td className="px-4 py-2.5">{row.isDefault ? <Badge value="DEFAULT" /> : '—'}</td>
                    <td className="px-4 py-2.5">
                      <Badge value={row.active ? 'ACTIVE' : 'INACTIVE'} />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        {can('GST_SETTINGS', 'edit') && (
                          <button className="btn-ghost p-1.5" onClick={() => openEdit(row)} title="Edit">
                            <Pencil size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit GST Registration' : 'Add GST Registration'}
        size="lg"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={saveMutation.isPending || !canEdit} onClick={validateAndSave}>
              Save
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">GSTIN *</label>
              <input
                className="input font-mono uppercase"
                maxLength={15}
                value={form.gstin}
                onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
              />
            </div>
            <div>
              <label className="label">Legal Name *</label>
              <input className="input" value={form.legalName} onChange={(e) => setForm((f) => ({ ...f, legalName: e.target.value }))} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Trade Name</label>
              <input className="input" value={form.tradeName} onChange={(e) => setForm((f) => ({ ...f, tradeName: e.target.value }))} />
            </div>
            <div />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">State *</label>
              <input className="input" value={form.stateName} onChange={(e) => setForm((f) => ({ ...f, stateName: e.target.value }))} />
            </div>
            <div>
              <label className="label">State Code *</label>
              <input className="input" value={form.stateCode} onChange={(e) => setForm((f) => ({ ...f, stateCode: e.target.value }))} />
            </div>
          </div>
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.isDefault} onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))} />
              Default Registration
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
              Active
            </label>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function HeadsTab() {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GstHead | null>(null);
  const [form, setForm] = useState(emptyHeadForm);

  const { data, isLoading } = useQuery({ queryKey: ['gst-heads'], queryFn: () => gstSettingsApi.listHeads() });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyHeadForm);
    setModalOpen(true);
  };

  const openEdit = (row: GstHead) => {
    setEditing(row);
    setForm({ name: row.name, description: row.description ?? '', category: row.category, taxType: row.taxType });
    setModalOpen(true);
  };

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['gst-heads'] });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: GstHeadInput = {
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        category: form.category as GstHeadCategory,
        taxType: form.taxType as GstTaxType,
      };
      return editing ? gstSettingsApi.updateHead(editing.id, payload) : gstSettingsApi.createHead(payload);
    },
    onSuccess: () => {
      toast.success('GST head saved');
      setModalOpen(false);
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: (row: GstHead) => (row.active ? gstSettingsApi.deactivateHead(row.id) : gstSettingsApi.activateHead(row.id)),
    onSuccess: () => {
      toast.success('GST head status updated');
      invalidate();
    },
    onError: (err) => toast.error(apiErrorMessage(err)),
  });

  const validateAndSave = () => {
    if (!form.name.trim()) {
      toast.error('Name is mandatory.');
      return;
    }
    if (!form.category || !form.taxType) {
      toast.error('Category and Tax Type are mandatory.');
      return;
    }
    saveMutation.mutate();
  };

  return (
    <div>
      {can('GST_HEADS', 'add') && (
        <div className="mb-4 flex justify-end">
          <button className="btn-primary" onClick={openCreate}>
            <Plus size={16} /> Add GST Head
          </button>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Tax Type</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    Loading...
                  </td>
                </tr>
              ) : (data ?? []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    No GST heads defined yet.
                  </td>
                </tr>
              ) : (
                (data ?? []).map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-2.5 font-medium">{row.name}</td>
                    <td className="px-4 py-2.5">{row.description ?? '—'}</td>
                    <td className="px-4 py-2.5">{row.category}</td>
                    <td className="px-4 py-2.5">{row.taxType}</td>
                    <td className="px-4 py-2.5">
                      <Badge value={row.active ? 'ACTIVE' : 'INACTIVE'} />
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        {can('GST_HEADS', 'edit') && (
                          <button className="btn-ghost p-1.5" onClick={() => openEdit(row)} title="Edit">
                            <Pencil size={15} />
                          </button>
                        )}
                        {row.active
                          ? can('GST_HEADS', 'delete') && (
                              <button
                                className="btn-ghost p-1.5 text-red-500"
                                onClick={() => toggleActiveMutation.mutate(row)}
                                title="Deactivate"
                              >
                                <Ban size={15} />
                              </button>
                            )
                          : can('GST_HEADS', 'edit') && (
                              <button
                                className="btn-ghost p-1.5 text-emerald-600"
                                onClick={() => toggleActiveMutation.mutate(row)}
                                title="Activate"
                              >
                                <CheckCircle2 size={15} />
                              </button>
                            )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit GST Head' : 'Add GST Head'}
        size="md"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" disabled={saveMutation.isPending} onClick={validateAndSave}>
              Save
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="label">Name *</label>
            <input className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Category *</label>
              <select className="input" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as GstHeadCategory }))}>
                <option value="">Select Category</option>
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Tax Type *</label>
              <select className="input" value={form.taxType} onChange={(e) => setForm((f) => ({ ...f, taxType: e.target.value as GstTaxType }))}>
                <option value="">Select Tax Type</option>
                {TAX_TYPE_OPTIONS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
