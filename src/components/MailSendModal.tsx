import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Send,
  Mail,
  Check,
  Copy,
  AlertCircle,
  ExternalLink,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { SheetRow } from '../types/sheet';
import { APPS_SCRIPT_CODE } from '../services/appsScriptApi';

export interface TeamRecipient {
  id: string;
  name: string;
  email: string;
}

const TEAM_RECIPIENTS_STORAGE_KEY = 'collabsheet_team_recipients_v1';

export const DEFAULT_TEAM_RECIPIENTS: TeamRecipient[] = [
  {
    id: 'sgu-ugincharge',
    name: 'sgu ugincharge',
    email: 'sgu.ugincharge@ginzalimited.com',
  },
  {
    id: 'soie-dispatch',
    name: 'soie dispatch',
    email: 'soie.dispatch@ginzalimited.com',
  },
  {
    id: 'soie-mpdispatch',
    name: 'Soie Mpdispatch',
    email: 'Soie.mpdispatch@ginzalimited.com',
  },
  {
    id: 'yash-bohra',
    name: 'Yash Bohra',
    email: 'yash.bohra@ginzalimited.com',
  },
  {
    id: 'namrata-jain',
    name: 'Namrata Jain',
    email: 'soie.marketing1@ginzalimited.com',
  },
  {
    id: 'marketing-team',
    name: 'Marketing Team',
    email: 'marketing@hektor.in',
  },
  {
    id: 'navya',
    name: 'Navya',
    email: 'soie.marketing@ginzalimited.com',
  },
  {
    id: 'kamo-chopra',
    name: 'Kamo Chopra',
    email: 'kamochopra53@gmail.com',
  },
  {
    id: 'tush-padavi',
    name: 'Tush Padavi',
    email: 'tushpadavi1@gmail.com',
  },
];

function loadSavedRecipients(): TeamRecipient[] {
  try {
    const raw = localStorage.getItem(TEAM_RECIPIENTS_STORAGE_KEY);
    if (!raw) return DEFAULT_TEAM_RECIPIENTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_TEAM_RECIPIENTS;
    const valid = parsed.filter(
      (item): item is TeamRecipient =>
        item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.email === 'string'
    );
    return valid.length > 0 ? valid : DEFAULT_TEAM_RECIPIENTS;
  } catch {
    return DEFAULT_TEAM_RECIPIENTS;
  }
}

interface MailSendModalProps {
  row: SheetRow | null;
  hasAppsScript: boolean;
  isSending: boolean;
  sendError: string | null;
  needsScriptUpdate: boolean;
  onSend: (params: {
    to: string;
    cc: string;
    subject: string;
    htmlBody: string;
    textBody: string;
    statusText: string;
  }) => Promise<void>;
  onClose: () => void;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmailContent(
  row: SheetRow,
  customNote: string
): {
  htmlBody: string;
  textBody: string;
  tableRows: Array<{ label: string; value: string }>;
} {
  const v = row.values;
  const tableRows: Array<{ label: string; value: string }> = [
    { label: 'Name', value: v.name || '-' },
    { label: 'Contact', value: v.contact || '-' },
    { label: 'Address', value: v.address || '-' },
    { label: 'Product', value: v.product || '-' },
    { label: 'Color Name', value: v.colorName || '-' },
    { label: 'Size', value: v.size || '-' },
  ];

  const rowsHtml = tableRows
    .map(
      (item, idx) => `
      <tr style="background-color:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
        <td style="padding:9px 12px;border:1px solid #e2e8f0;font-weight:600;color:#334155;width:38%;font-size:13px;">${escapeHtml(
          item.label
        )}</td>
        <td style="padding:9px 12px;border:1px solid #e2e8f0;color:#0f172a;font-size:13px;">${escapeHtml(
          item.value
        )}</td>
      </tr>`
    )
    .join('');

  const noteHtml = customNote.trim()
    ? `<p style="margin:14px 0;padding:10px 14px;background-color:#f0fdf4;border-left:3px solid #059669;color:#064e3b;font-size:13px;"><strong>Note:</strong> ${escapeHtml(
        customNote.trim()
      )}</p>`
    : '';

  const htmlBody = `
  <div style="font-family:'Segoe UI',Arial,sans-serif;color:#0f172a;max-width:640px;margin:0 auto;line-height:1.5;">
    <p style="font-size:14px;margin-bottom:10px;">Dear Team,</p>
    <p style="font-size:13px;color:#334155;margin-bottom:16px;">
      Please find the UGC creator collaboration details attached below. Please check and proceed accordingly.
    </p>
    ${noteHtml}
    <table style="width:100%;border-collapse:collapse;border:1px solid #cbd5e1;margin-bottom:16px;">
      <thead>
        <tr style="background-color:#065f46;color:#ffffff;">
          <th style="padding:10px 12px;text-align:left;font-size:12px;letter-spacing:0.4px;border:1px solid #065f46;">Heading</th>
          <th style="padding:10px 12px;text-align:left;font-size:12px;letter-spacing:0.4px;border:1px solid #065f46;">Details</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>
    <p style="font-size:13px;color:#334155;margin-top:18px;">
      Regards,<br/>
      <strong>Hektor Collaboration &amp; Dispatch Desk</strong>
    </p>
  </div>`.trim();

  const textLines = [
    'Dear Team,',
    '',
    'Please find the UGC creator collaboration details attached below. Please check and proceed accordingly.',
    ...(customNote.trim() ? ['', `Note: ${customNote.trim()}`] : []),
    '',
    ...tableRows.map((r) => `${r.label}: ${r.value}`),
    '',
    'Regards,',
    'Hektor Collaboration & Dispatch Desk',
  ];

  return {
    htmlBody,
    textBody: textLines.join('\n'),
    tableRows,
  };
}

export const MailSendModal: React.FC<MailSendModalProps> = ({
  row,
  hasAppsScript,
  isSending,
  sendError,
  needsScriptUpdate,
  onSend,
  onClose,
}) => {
  const [recipients, setRecipients] = useState<TeamRecipient[]>(() =>
    loadSavedRecipients()
  );
  const [selectedTeamIds, setSelectedTeamIds] = useState<Set<string>>(
    () => new Set()
  );
  const [showAddRecipient, setShowAddRecipient] = useState(false);
  const [newRecipientName, setNewRecipientName] = useState('');
  const [newRecipientEmail, setNewRecipientEmail] = useState('');
  const [recipientFormError, setRecipientFormError] = useState<string | null>(
    null
  );

  const [subject, setSubject] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [copiedTable, setCopiedTable] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        TEAM_RECIPIENTS_STORAGE_KEY,
        JSON.stringify(recipients)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [recipients]);

  useEffect(() => {
    if (!row) return;
    setSelectedTeamIds(new Set());
    setCustomNote('');
    setLocalError(null);
    setShowAddRecipient(false);
    setNewRecipientName('');
    setNewRecipientEmail('');
    setRecipientFormError(null);
    const creatorName = row.values.name.trim();
    setSubject(creatorName ? `UGC Creator - ${creatorName}` : 'UGC Creator -');
  }, [row]);

  useEffect(() => {
    if (!row) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSending) onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [row, isSending, onClose]);

  const selectedMembers = useMemo(
    () => recipients.filter((m) => selectedTeamIds.has(m.id)),
    [recipients, selectedTeamIds]
  );

  const emailContent = useMemo(() => {
    if (!row) return null;
    return buildEmailContent(row, customNote);
  }, [row, customNote]);

  if (!row || !emailContent) return null;

  const toAddresses = Array.from(new Set(selectedMembers.map((m) => m.email)));
  const toHeader = toAddresses.join(', ');

  const gmailComposeUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    toHeader
  )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    emailContent.textBody
  )}`;

  const toggleMember = (id: string) => {
    setSelectedTeamIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllMembers = () => {
    if (recipients.length === 0) return;
    if (selectedTeamIds.size === recipients.length) {
      setSelectedTeamIds(new Set());
    } else {
      setSelectedTeamIds(new Set(recipients.map((m) => m.id)));
    }
  };

  const handleAddRecipient = () => {
    const trimmedEmail = newRecipientEmail.trim();
    const trimmedName =
      newRecipientName.trim() || trimmedEmail.split('@')[0] || 'Recipient';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setRecipientFormError('Please enter a valid email address.');
      return;
    }

    const exists = recipients.some(
      (r) => r.email.toLowerCase() === trimmedEmail.toLowerCase()
    );
    if (exists) {
      setRecipientFormError('This email address is already in the list.');
      return;
    }

    const newItem: TeamRecipient = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      email: trimmedEmail,
    };

    setRecipients((prev) => [...prev, newItem]);
    setSelectedTeamIds((prev) => new Set([...prev, newItem.id]));
    setNewRecipientName('');
    setNewRecipientEmail('');
    setRecipientFormError(null);
    setShowAddRecipient(false);
  };

  const handleDeleteRecipient = (id: string) => {
    setRecipients((prev) => prev.filter((r) => r.id !== id));
    setSelectedTeamIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const handleResetRecipients = () => {
    setRecipients(DEFAULT_TEAM_RECIPIENTS);
    setSelectedTeamIds(new Set());
    setRecipientFormError(null);
  };

  const handleCopyTable = async () => {
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const htmlBlob = new Blob([emailContent.htmlBody], {
          type: 'text/html',
        });
        const textBlob = new Blob([emailContent.textBody], {
          type: 'text/plain',
        });
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': htmlBlob,
            'text/plain': textBlob,
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(emailContent.textBody);
      }
      setCopiedTable(true);
      setTimeout(() => setCopiedTable(false), 1800);
    } catch {
      await navigator.clipboard?.writeText(emailContent.textBody);
      setCopiedTable(true);
      setTimeout(() => setCopiedTable(false), 1800);
    }
  };

  const handleCopyScript = () => {
    navigator.clipboard?.writeText(APPS_SCRIPT_CODE);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 1800);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (toAddresses.length === 0) {
      setLocalError('Please select at least one recipient from Team Recipients.');
      return;
    }
    if (!subject.trim()) {
      setLocalError('Please enter an email subject.');
      return;
    }

    setLocalError(null);
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${pad(now.getDate())}/${pad(now.getMonth() + 1)} ${pad(
      now.getHours()
    )}:${pad(now.getMinutes())}`;
    const namesSummary = selectedMembers.map((m) => m.name).join(', ');
    const statusText = namesSummary
      ? `Sent (${stamp}) → ${namesSummary}`
      : `Sent (${stamp})`;

    await onSend({
      to: toHeader,
      cc: '',
      subject: subject.trim(),
      htmlBody: emailContent.htmlBody,
      textBody: emailContent.textBody,
      statusText,
    });
  };

  const displayError = localError || sendError;
  const listChangedFromDefault =
    recipients.length !== DEFAULT_TEAM_RECIPIENTS.length ||
    recipients.some(
      (r, idx) =>
        r.email !== DEFAULT_TEAM_RECIPIENTS[idx]?.email ||
        r.name !== DEFAULT_TEAM_RECIPIENTS[idx]?.name
    );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-[2px] p-4"
      onClick={() => !isSending && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mail-send-modal-title"
        className="w-full max-w-4xl max-h-[90vh] bg-white border border-slate-200 rounded-xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="mail-send-modal-title"
                className="text-sm font-bold text-slate-900 truncate"
              >
                Send Collaboration &amp; Order Mail
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Row {row.sheetRowNumber ?? 'New'} · {row.values.name || 'Unnamed Creator'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSending}
            onClick={onClose}
            aria-label="Close mail window"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5"
        >
          {/* Left Column: Team Recipients, Subject & Note */}
          <div className="lg:col-span-6 space-y-4">
            {/* Selectable Team Members (To Recipients) */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Team Recipients — To ({selectedMembers.length}/
                  {recipients.length})
                </span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddRecipient((v) => !v);
                      setRecipientFormError(null);
                    }}
                    className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-0.5"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add</span>
                  </button>
                  {listChangedFromDefault && (
                    <button
                      type="button"
                      onClick={handleResetRecipients}
                      title="Restore default recipients"
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800 inline-flex items-center gap-0.5"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={toggleAllMembers}
                    className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
                  >
                    {recipients.length > 0 &&
                    selectedTeamIds.size === recipients.length ? (
                      <>
                        <CheckSquare className="w-3 h-3" />
                        <span>Clear</span>
                      </>
                    ) : (
                      <>
                        <Square className="w-3 h-3" />
                        <span>Select All</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {showAddRecipient && (
                <div className="px-3.5 py-2.5 bg-emerald-50/50 border-b border-slate-200 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newRecipientName}
                      onChange={(e) => setNewRecipientName(e.target.value)}
                      placeholder="Recipient name"
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-emerald-600"
                    />
                    <input
                      type="email"
                      value={newRecipientEmail}
                      onChange={(e) => setNewRecipientEmail(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddRecipient();
                        }
                      }}
                      placeholder="email@domain.com"
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-emerald-600"
                    />
                  </div>
                  {recipientFormError && (
                    <p className="text-[11px] text-rose-700">
                      {recipientFormError}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddRecipient(false);
                        setRecipientFormError(null);
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleAddRecipient}
                      className="px-3 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded"
                    >
                      Add Recipient
                    </button>
                  </div>
                </div>
              )}

              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto bg-white">
                {recipients.length === 0 ? (
                  <div className="px-3.5 py-4 text-center text-xs text-slate-500">
                    No recipients in list. Click <strong>+ Add</strong> or{' '}
                    <strong>Reset</strong>.
                  </div>
                ) : (
                  recipients.map((member) => {
                    const checked = selectedTeamIds.has(member.id);
                    return (
                      <div
                        key={member.id}
                        className={`px-3.5 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                          checked ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <label className="flex items-center justify-between gap-2.5 flex-1 min-w-0 cursor-pointer">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleMember(member.id)}
                              className="w-3.5 h-3.5 accent-emerald-600 rounded shrink-0"
                            />
                            <span className="font-semibold text-slate-900 truncate">
                              {member.name}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-500 truncate">
                            {member.email}
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecipient(member.id)}
                          title={`Remove ${member.name}`}
                          aria-label={`Remove ${member.name}`}
                          className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Subject & Optional Note */}
            <div className="space-y-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Subject
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Additional Note (Optional)
                </label>
                <textarea
                  rows={2}
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="Optional message for the team..."
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-600 resize-none"
                />
              </div>
            </div>
          </div>

          {/* Right Column: Table Preview & Fallback Helpers */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="border border-slate-200 rounded-lg overflow-hidden flex-1 flex flex-col">
              <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Email Preview
                </span>
                <button
                  type="button"
                  onClick={handleCopyTable}
                  className="px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 inline-flex items-center gap-1"
                >
                  {copiedTable ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Copy Table</span>
                    </>
                  )}
                </button>
              </div>

              <div className="p-3.5 bg-white text-xs space-y-2.5 overflow-y-auto">
                <div className="text-[11px] text-slate-500 space-y-0.5 pb-2 border-b border-slate-100">
                  <p className="truncate">
                    <span className="font-semibold text-slate-700">To:</span>{' '}
                    {toHeader || 'Select team recipient(s)'}
                  </p>
                  <p className="truncate">
                    <span className="font-semibold text-slate-700">Subject:</span>{' '}
                    {subject}
                  </p>
                </div>

                <div className="text-[11px] text-slate-700 space-y-1">
                  <p className="font-medium">Dear Team,</p>
                  <p className="text-slate-600">
                    Please find the UGC creator collaboration details attached below. Please check
                    and proceed accordingly.
                  </p>
                </div>

                {customNote.trim() && (
                  <div className="px-3 py-2 bg-emerald-50 border-l-2 border-emerald-600 text-emerald-950 text-[11px]">
                    <span className="font-semibold">Note:</span> {customNote.trim()}
                  </div>
                )}

                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-emerald-800 text-white">
                      <th className="px-2.5 py-1.5 text-left font-semibold border border-emerald-800 w-2/5">
                        Heading
                      </th>
                      <th className="px-2.5 py-1.5 text-left font-semibold border border-emerald-800">
                        Details
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {emailContent.tableRows.map((item, idx) => (
                      <tr
                        key={item.label}
                        className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}
                      >
                        <td className="px-2.5 py-1.5 font-semibold text-slate-700 border border-slate-200">
                          {item.label}
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-900 border border-slate-200 break-words">
                          {item.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {displayError && (
              <div className="px-3 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <div className="space-y-2 flex-1">
                  <p>{displayError}</p>
                  {needsScriptUpdate && (
                    <div className="pt-1 border-t border-rose-200/80 space-y-2">
                      <p className="text-[11px] text-rose-900">
                        To send emails directly from this button, paste the updated Apps Script
                        code in Google Sheets (<strong>Extensions → Apps Script</strong>) and
                        deploy a <strong>New version</strong>, or send immediately via Gmail Web:
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCopyScript}
                          className="px-2.5 py-1 text-[11px] font-semibold text-slate-800 bg-white border border-slate-300 rounded hover:bg-slate-50 inline-flex items-center gap-1"
                        >
                          {copiedScript ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Copied Script</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy Updated Apps Script</span>
                            </>
                          )}
                        </button>
                        {toAddresses.length > 0 && (
                          <a
                            href={gmailComposeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded inline-flex items-center gap-1"
                          >
                            <span>Open in Gmail</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {!hasAppsScript && !displayError && toAddresses.length > 0 && (
              <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center justify-between gap-2">
                <span>
                  Direct sending uses the connected Apps Script Web App. You can also compose in
                  Gmail directly:
                </span>
                <a
                  href={gmailComposeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 font-semibold text-emerald-800 bg-white border border-emerald-300 rounded hover:bg-emerald-50 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <span>Gmail Web</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-slate-500">
            {row.values.mailSend ? (
              <span>Last status: {row.values.mailSend}</span>
            ) : (
              <span>Sends from the Apps Script owner&apos;s Google account</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {toAddresses.length > 0 && (
              <a
                href={gmailComposeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>Open in Gmail</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              disabled={isSending}
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            {hasAppsScript && (
              <button
                type="button"
                disabled={isSending}
                onClick={() => formRef.current?.requestSubmit()}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSending ? 'Sending...' : 'Send Mail'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
