"use client";

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, FileText, Upload, Clock, CheckCircle, Loader2,
  ChevronDown, ChevronUp, Star, X, File as FileIcon, Send, Download, Paperclip
} from 'lucide-react';
import { classroomStreamService, Assignment, AssignmentSubmission } from '@/services/classroomStreamService';
import { TactileButton } from '@/components/UI/TactileButton';
import { useLocale, useTranslations } from 'next-intl';
import toast from 'react-hot-toast';

interface AssignmentsTabProps {
  classId: string;
  assignments: Assignment[];
  isTeacher: boolean;
  onAssignmentCreated: (a: Assignment) => void;
}

const AssignmentsTab: React.FC<AssignmentsTabProps> = ({
  classId, assignments, isTeacher, onAssignmentCreated,
}) => {
  const t = useTranslations('classroom.assignments');
  const tc = useTranslations('common');
  // Langue de l'interface : sert à écrire les dates comme le lecteur les attend.
  const locale = useLocale();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', due_date: '', type: 'TEXT' as 'TEXT' | 'FILE', max_points: '20' });
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [fileSelections, setFileSelections] = useState<Record<string, File>>({});
  const [grading, setGrading] = useState<Record<string, { score: string; feedback: string }>>({});
  const [savedGrades, setSavedGrades] = useState<Record<string, boolean>>({});

  const handleCreate = async () => {
    if (!form.title.trim()) return toast.error(t('titleRequired'));
    const maxPoints = Number(form.max_points);
    if (!Number.isFinite(maxPoints) || maxPoints <= 0 || maxPoints > 1000) {
      toast.error(t('maxPointsInvalid'));
      return;
    }
    try {
      setIsCreating(true);
      let attachment_url: string | undefined;
      let attachment_name: string | undefined;

      if (attachmentFile) {
        toast.loading(t('uploadingAttachment'), { id: 'attach-upload' });
        const { url } = await classroomStreamService.uploadFile(attachmentFile);
        toast.dismiss('attach-upload');
        attachment_url = url;
        attachment_name = attachmentFile.name;
      }

      const assignment = await classroomStreamService.createAssignment(classId, {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
        due_date: form.due_date || undefined,
        type: form.type,
        attachment_url,
        attachment_name,
        max_points: maxPoints,
      });
      onAssignmentCreated(assignment);
      setForm({ title: '', description: '', due_date: '', type: 'TEXT', max_points: '20' });
      setAttachmentFile(null);
      setShowCreateForm(false);
      toast.success(t('created'));
    } catch (err: any) {
      toast.error(err.message || t('createFailed'));
    } finally {
      setIsCreating(false);
    }
  };

  const handleSubmit = async (assignmentId: string, type: 'TEXT' | 'FILE') => {
    try {
      setSubmitting(assignmentId);
      let content = '';

      if (type === 'TEXT') {
        content = textAnswers[assignmentId] || '';
        if (!content.trim()) return toast.error(t('emptyAnswer'));
      } else {
        const file = fileSelections[assignmentId];
        if (!file) return toast.error(t('selectFile'));
        toast.loading(t('uploading'), { id: 'upload' });
        const { url } = await classroomStreamService.uploadFile(file);
        toast.dismiss('upload');
        content = url;
      }

      await classroomStreamService.submitAssignment(classId, assignmentId, content);
      toast.success(t('submitted'));
    } catch (err: any) {
      toast.error(err.message || t('submitFailed'));
    } finally {
      setSubmitting(null);
    }
  };

  const handleGrade = async (assignmentId: string, submissionId: string, maxPoints: number) => {
    const g = grading[submissionId];
    if (!g?.score) return toast.error(t('scoreRequired'));
    const value = parseFloat(g.score.replace(',', '.'));
    if (!Number.isFinite(value) || value < 0 || value > maxPoints) {
      return toast.error(t('scoreOutOfRange', { max: maxPoints }));
    }
    try {
      await classroomStreamService.gradeSubmission(
        classId, assignmentId, submissionId,
        value, g.feedback
      );
      setSavedGrades(prev => ({ ...prev, [submissionId]: true }));
      toast.success(t('gradeSaved'));
    } catch (err: any) {
      toast.error(err.message || t('gradeFailed'));
    }
  };

  const formatDue = (d?: string) =>
    d ? new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(d)) : null;

  const isPastDue = (d?: string) => d ? new Date(d) < new Date() : false;

  return (
    <div className="space-y-4">
      {/* Create button */}
      {isTeacher && (
        <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden">
          <button
            onClick={() => setShowCreateForm(!showCreateForm)}
            aria-expanded={showCreateForm}
            className="w-full flex items-center gap-3 px-6 py-4 text-left hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors"
          >
            <div className="w-9 h-9 bg-[#99334C]/10 rounded-xl flex items-center justify-center">
              <Plus className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
            </div>
            <span className="font-semibold text-gray-700 dark:text-gray-300">{t('createToggle')}</span>
          </button>

          <AnimatePresence>
            {showCreateForm && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden border-t border-gray-100 dark:border-gray-800"
              >
                <div className="p-6 space-y-4">
                  <div>
                    <label htmlFor="assignment-title" className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">{t('titleLabel')}</label>
                    <input
                      type="text"
                      value={form.title}
                      onChange={(e) => setForm(p => ({ ...p, title: e.target.value }))}
                      id="assignment-title"
                      aria-required="true"
                      placeholder={t('titlePlaceholder')}
                      className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#99334C]/30"
                    />
                  </div>
                  <div>
                    <label htmlFor="assignment-description" className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">{t('descriptionLabel')}</label>
                    <textarea
                      id="assignment-description"
                      rows={2}
                      value={form.description}
                      onChange={(e) => setForm(p => ({ ...p, description: e.target.value }))}
                      placeholder={t('descriptionPlaceholder')}
                      className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm resize-none outline-none focus:ring-2 focus:ring-[#99334C]/30"
                    />
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="assignment-due" className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">{t('dueLabel')}</label>
                      <input
                        id="assignment-due"
                        type="datetime-local"
                        value={form.due_date}
                        onChange={(e) => setForm(p => ({ ...p, due_date: e.target.value }))}
                        className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#99334C]/30"
                      />
                    </div>
                    <div>
                      <label htmlFor="assignment-type" className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">{t('typeLabel')}</label>
                      <select
                        id="assignment-type"
                        value={form.type}
                        onChange={(e) => setForm(p => ({ ...p, type: e.target.value as 'TEXT' | 'FILE' }))}
                        className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm outline-none"
                      >
                        <option value="TEXT">{t('typeText')}</option>
                        <option value="FILE">{t('typeFile')}</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="assignment-max-points" className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">{t('maxPointsLabel')}</label>
                      <input
                        id="assignment-max-points"
                        type="number"
                        min="1"
                        max="1000"
                        step="1"
                        value={form.max_points}
                        onChange={(e) => setForm(p => ({ ...p, max_points: e.target.value }))}
                        className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#99334C]/30"
                      />
                    </div>
                  </div>
                  <div>
                    <span className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">{t('attachmentLabel')}</span>
                    <label className="flex items-center gap-3 cursor-pointer bg-gray-50 dark:bg-gray-800 border border-dashed border-gray-300 dark:border-gray-600 rounded-xl px-4 py-3 hover:border-[#99334C] focus-within:border-[#99334C] transition-colors">
                      <input
                        type="file"
                        className="sr-only"
                        aria-label={t('attachmentLabel')}
                        onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                      />
                      <Paperclip className="w-4 h-4 text-gray-400 shrink-0" aria-hidden="true" />
                      {attachmentFile ? (
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="text-sm text-gray-700 dark:text-gray-300 truncate">{attachmentFile.name}</span>
                          <button
                            type="button"
                            onClick={(e) => { e.preventDefault(); setAttachmentFile(null); }}
                            aria-label={t('removeAttachment')}
                            className="ml-auto shrink-0 text-gray-400 hover:text-red-500 transition-colors"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-sm text-gray-400">{t('attachmentPlaceholder')}</span>
                      )}
                    </label>
                  </div>
                  <div className="flex justify-end gap-3">
                    <TactileButton variant="secondary" onClick={() => { setShowCreateForm(false); setAttachmentFile(null); }}>{tc('cancel')}</TactileButton>
                    <TactileButton variant="primary" onClick={handleCreate} isLoading={isCreating}>{t('createSubmit')}</TactileButton>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Assignments list */}
      {assignments.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-gray-900 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700">
          <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" aria-hidden="true" />
          <p className="font-semibold text-gray-500">{t('empty')}</p>
          {isTeacher && <p className="text-sm text-gray-400 mt-1">{t('emptyHint')}</p>}
        </div>
      ) : (
        assignments.map((assignment) => {
          const isExpanded = expandedId === assignment.id;
          const mySubmission = assignment.submissions?.[0];
          const due = formatDue(assignment.due_date);
          const late = isPastDue(assignment.due_date);

          return (
            <div key={assignment.id} className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm overflow-hidden">
              {/* Assignment header */}
              <button
                onClick={() => setExpandedId(isExpanded ? null : assignment.id)}
                aria-expanded={isExpanded}
                className="w-full flex items-center justify-between p-5 text-left hover:bg-gray-50 dark:hover:bg-gray-800/30 transition-colors"
              >
                <div className="flex items-start gap-4">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${mySubmission ? 'bg-green-50 dark:bg-green-900/20' : late ? 'bg-red-50 dark:bg-red-900/20' : 'bg-[#99334C]/10'}`}>
                    {mySubmission
                      ? <CheckCircle className="w-5 h-5 text-green-600" aria-hidden="true" />
                      : assignment.type === 'FILE'
                        ? <Upload className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                        : <FileText className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                    }
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 dark:text-white">{assignment.title}</h3>
                    {assignment.description && (
                      <p className="text-sm text-gray-500 mt-0.5 line-clamp-1">{assignment.description}</p>
                    )}
                    <div className="flex items-center gap-3 mt-1.5">
                      {due && (
                        <span className={`flex items-center gap-1 text-xs font-medium ${late && !mySubmission ? 'text-red-500' : 'text-gray-400'}`}>
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {late && !mySubmission ? t('lateDue', { date: due }) : due}
                        </span>
                      )}
                      {isTeacher && (
                        <span className="text-xs text-gray-400">{t('submissionsCount', { count: assignment._count?.submissions || 0 })}</span>
                      )}
                    </div>
                  </div>
                </div>
                {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" aria-hidden="true" /> : <ChevronDown className="w-4 h-4 text-gray-400" aria-hidden="true" />}
              </button>

              {/* Expanded content */}
              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden border-t border-gray-100 dark:border-gray-800"
                  >
                    <div className="p-5">
                      {/* Student view */}
                      {!isTeacher && (
                        <>
                          {assignment.attachment_url && (
                            <a
                              href={assignment.attachment_url}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="flex items-center gap-2.5 px-4 py-3 mb-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors group"
                            >
                              <Download className="w-4 h-4 text-blue-600 group-hover:scale-110 transition-transform" aria-hidden="true" />
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">{t('teacherAttachment')}</p>
                                {assignment.attachment_name && (
                                  <p className="text-xs text-blue-500 truncate">{assignment.attachment_name}</p>
                                )}
                              </div>
                              <span className="text-xs font-bold text-blue-600 bg-blue-100 dark:bg-blue-900/40 px-2 py-0.5 rounded-full">{t('download')}<span className="sr-only"> {t('opensInNewTab')}</span></span>
                            </a>
                          )}
                          {mySubmission ? (
                            <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4 border border-green-100 dark:border-green-800">
                              <div className="flex items-center gap-2 mb-2">
                                <CheckCircle className="w-4 h-4 text-green-600" aria-hidden="true" />
                                <p className="text-sm font-bold text-green-700 dark:text-green-400">{t('submittedTitle')}</p>
                              </div>
                              <p className="text-xs text-green-600 dark:text-green-400 break-all">{mySubmission.content}</p>
                              {mySubmission.score !== undefined && mySubmission.score !== null && (
                                <div className="mt-3 p-3 bg-white dark:bg-gray-900 rounded-lg border">
                                  <p className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-1"><Star className="w-4 h-4 text-amber-400" aria-hidden="true" /> {t('score', { score: mySubmission.score, max: assignment.max_points ?? 20 })}</p>
                                  {mySubmission.feedback && <p className="text-xs text-gray-500 mt-1">{mySubmission.feedback}</p>}
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {assignment.type === 'TEXT' ? (
                                <textarea
                                  rows={4}
                                  value={textAnswers[assignment.id] || ''}
                                  onChange={(e) => setTextAnswers(p => ({ ...p, [assignment.id]: e.target.value }))}
                                  placeholder={t('answerPlaceholder')}
                                  aria-label={t('answerLabel')}
                                  className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm resize-none outline-none focus:ring-2 focus:ring-[#99334C]/30"
                                />
                              ) : (
                                <div>
                                  <label className="flex items-center gap-2 cursor-pointer bg-gray-50 dark:bg-gray-800 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl px-4 py-8 hover:border-[#99334C] focus-within:border-[#99334C] transition-colors">
                                    <input
                                      type="file"
                                      accept=".pdf,image/*"
                                      className="sr-only"
                                      aria-label={t('pickPdf')}
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) setFileSelections(p => ({ ...p, [assignment.id]: file }));
                                      }}
                                    />
                                    <div className="text-center w-full">
                                      {fileSelections[assignment.id] ? (
                                        <div className="flex items-center justify-center gap-2">
                                          <FileIcon className="w-5 h-5 text-[#99334C]" aria-hidden="true" />
                                          <span className="text-sm text-gray-700 dark:text-gray-300">{fileSelections[assignment.id].name}</span>
                                        </div>
                                      ) : (
                                        <>
                                          <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" aria-hidden="true" />
                                          <p className="text-sm text-gray-500">{t('pickPdf')}</p>
                                        </>
                                      )}
                                    </div>
                                  </label>
                                </div>
                              )}
                              <div className="flex justify-end">
                                <TactileButton
                                  variant="primary"
                                  onClick={() => handleSubmit(assignment.id, assignment.type)}
                                  isLoading={submitting === assignment.id}
                                  leftIcon={<Send className="w-4 h-4" aria-hidden="true" />}
                                >
                                  {t('submit')}
                                </TactileButton>
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {/* Teacher view: list of submissions */}
                      {isTeacher && (
                        <div className="space-y-3">
                          {assignment.attachment_url && (
                            <a
                              href={assignment.attachment_url}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-2 px-3 py-2 bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors text-sm text-gray-600 dark:text-gray-400"
                            >
                              <Paperclip className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{assignment.attachment_name || t('attachmentDefaultName')}</span>
                              <span className="sr-only">{t('opensInNewTab')}</span>
                            </a>
                          )}
                          <p className="text-sm font-bold text-gray-700 dark:text-gray-300">{t('submissionsCount', { count: assignment._count?.submissions || 0 })}</p>
                          {(!assignment.submissions || assignment.submissions.length === 0) ? (
                            <p className="text-sm text-gray-400 italic">{t('noSubmissions')}</p>
                          ) : (
                            assignment.submissions.map((sub: any) => (
                              <div key={sub.id} className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
                                <div className="flex items-center gap-2 mb-2">
                                  <div className="w-7 h-7 bg-[#99334C]/10 rounded-full flex items-center justify-center text-xs font-bold text-[#99334C]">
                                    {sub.student?.firstname?.[0]}{sub.student?.lastname?.[0]}
                                  </div>
                                  <p className="text-sm font-bold text-gray-900 dark:text-white">{sub.student?.firstname} {sub.student?.lastname}</p>
                                </div>
                                <p className="text-xs text-gray-500 break-all mb-3">
                                  {sub.content.startsWith('http') ? (
                                    <a href={sub.content} target="_blank" rel="noreferrer" className="text-blue-500 underline">{t('viewFile')}<span className="sr-only"> {t('opensInNewTab')}</span></a>
                                  ) : sub.content}
                                </p>
                                <div className="grid grid-cols-3 gap-2">
                                  <input
                                    type="number"
                                    min="0"
                                    max={assignment.max_points ?? 20}
                                    step="0.25"
                                    placeholder={t('scorePlaceholder', { max: assignment.max_points ?? 20 })}
                                    aria-label={t('scoreLabel', { name: `${sub.student?.firstname ?? ''} ${sub.student?.lastname ?? ''}`.trim() })}
                                    defaultValue={sub.score ?? ''}
                                    onChange={(e) => setGrading(p => ({ ...p, [sub.id]: { ...p[sub.id], score: e.target.value } }))}
                                    className="col-span-1 px-3 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#99334C]/30"
                                  />
                                  <input
                                    type="text"
                                    placeholder={t('feedbackPlaceholder')}
                                    aria-label={t('feedbackLabel', { name: `${sub.student?.firstname ?? ''} ${sub.student?.lastname ?? ''}`.trim() })}
                                    defaultValue={sub.feedback ?? ''}
                                    onChange={(e) => setGrading(p => ({ ...p, [sub.id]: { ...p[sub.id], feedback: e.target.value } }))}
                                    className="col-span-2 px-3 py-1.5 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg text-sm outline-none focus:ring-2 focus:ring-[#99334C]/30"
                                  />
                                </div>
                                <div className="flex justify-end mt-2">
                                  <button
                                    onClick={() => handleGrade(assignment.id, sub.id, assignment.max_points ?? 20)}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-[#99334C] text-white rounded-lg text-xs font-bold hover:bg-[#7a283d] transition-all"
                                  >
                                    {savedGrades[sub.id] ? <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" /> : <Star className="w-3.5 h-3.5" aria-hidden="true" />}
                                    {savedGrades[sub.id] ? t('graded') : t('save')}
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })
      )}
    </div>
  );
};

export default AssignmentsTab;
