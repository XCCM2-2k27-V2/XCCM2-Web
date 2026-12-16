"use client";

import { PAGES } from '@/lib/routes';
import React, { useEffect, useState } from 'react';
import ConfirmationModal from '@/components/UI/ConfirmationModal';
import {
    Users,
    Search,
    RefreshCcw,
    Loader2,
    Shield,
    Trash2,
    Clock,
    UserCheck
} from 'lucide-react';
import { adminService } from '@/services/adminService';
import toast from 'react-hot-toast';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { useTranslations, useLocale } from 'next-intl';

type ConfirmModal =
    | { isOpen: true; type: 'role'; userId: string; currentRole: string }
    | { isOpen: true; type: 'delete'; userId: string; label: string }
    | null;

export default function UserManagement() {
    const t = useTranslations('admin.users');
    const locale = useLocale();
    const { isAdmin, isLoading: authLoading, user: authUser } = useAuth();
    const router = useRouter();
    const [searchTerm, setSearchTerm] = useState('');
    const [users, setUsers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [confirmModal, setConfirmModal] = useState<ConfirmModal>(null);

    useEffect(() => {
        if (!authLoading) {
            if (!isAdmin) {
                toast.error(t('accessDenied'));
                router.push(PAGES.editHome);
                return;
            }
            fetchUsers();
        }
    }, [authLoading, isAdmin, router]);

    const fetchUsers = async () => {
        try {
            setLoading(true);
            const data = await adminService.getAllUsers();
            const usersList = Array.isArray(data) ? data : ((data as any)?.users || data || []);
            setUsers(usersList);
        } catch (error) {
            console.error('Erreur fetch users:', error);
            toast.error(t('loadError'));
        } finally {
            setLoading(false);
        }
    };

    const toggleRole = async (userId: string, currentRole: string) => {
        const newRole = currentRole === 'admin' ? 'user' : 'admin';
        try {
            await adminService.updateUserRole(userId, newRole);
            toast.success(t('roleUpdated'));
            fetchUsers();
            setConfirmModal(null);
        } catch {
            toast.error(t('roleUpdateFailed'));
        }
    };

    const deleteUser = async (userId: string) => {
        try {
            await adminService.deleteUser(userId);
            toast.success(t('deleted'));
            setConfirmModal(null);
            fetchUsers();
        } catch (error: any) {
            toast.error(error?.message || t('deleteFailed'));
        }
    };

    const handleConfirm = () => {
        if (!confirmModal) return;
        if (confirmModal.type === 'role') {
            toggleRole(confirmModal.userId, confirmModal.currentRole);
        } else {
            deleteUser(confirmModal.userId);
        }
    };

    const filteredUsers = users.filter(user =>
        user.firstname?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.lastname?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        user.email?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (authLoading || loading) {
        return (
            <div className="flex h-96 items-center justify-center">
                <Loader2 className="animate-spin text-[#99334C]" size={40} />
            </div>
        );
    }

    return (
        <div className="space-y-8 max-w-7xl mx-auto pb-20">
            <header className="flex flex-col md:flex-row md:items-end justify-between gap-8">
                <div className="space-y-1">
                    <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-3">
                        <Users className="text-[#99334C]" size={26} aria-hidden="true" />
                        {t('title')}
                    </h1>
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                        {t('subtitle', { count: users.length })}
                    </p>
                </div>

                <div className="flex items-center gap-4">
                    <div className="relative group">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-[#99334C] transition-colors" size={14} aria-hidden="true" />
                        <input
                            type="text"
                            placeholder={t('searchPlaceholder')}
                            aria-label={t('searchLabel')}
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-10 pr-4 py-3 bg-white border border-gray-100 rounded-2xl focus:ring-4 focus:ring-[#99334C]/5 outline-none w-72 text-sm shadow-sm transition-all text-gray-600 font-medium hover:border-gray-200"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={fetchUsers}
                        className="p-3 bg-white border border-gray-100 rounded-2xl hover:bg-gray-50 text-gray-400 hover:text-[#99334C] transition-all shadow-sm hover:shadow-md active:scale-95"
                        title={t('refresh')}
                        aria-label={t('refresh')}
                    >
                        <RefreshCcw size={18} aria-hidden="true" />
                    </button>
                </div>
            </header>

            <div className="bg-white rounded-[24px] border border-gray-100 shadow-xl shadow-gray-200/20 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                        <thead>
                            <tr className="bg-gray-50/20 border-b border-gray-50">
                                <th scope="col" className="px-8 py-5 text-[10px] font-bold text-gray-400 uppercase tracking-widest">{t('columns.user')}</th>
                                <th scope="col" className="px-8 py-5 text-[10px] font-bold text-gray-400 uppercase tracking-widest">{t('columns.role')}</th>
                                <th scope="col" className="px-8 py-5 text-[10px] font-bold text-gray-400 uppercase tracking-widest">{t('columns.activity')}</th>
                                <th scope="col" className="px-8 py-5 text-[10px] font-bold text-gray-400 uppercase tracking-widest">{t('columns.registeredOn')}</th>
                                <th scope="col" className="px-8 py-5 text-[10px] font-bold text-gray-400 uppercase tracking-widest text-right">{t('columns.actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 text-gray-600">
                            {filteredUsers.map((user) => (
                                <tr key={user.user_id} className="hover:bg-gray-50/50 transition-all duration-300 group">
                                    <td className="px-8 py-5">
                                        <div className="flex items-center gap-4">
                                            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-gray-50 to-white border border-gray-100 flex items-center justify-center font-black text-gray-400 text-xs shadow-inner group-hover:from-[#99334C]/5 group-hover:text-[#99334C] group-hover:border-[#99334C]/10 transition-all duration-500">
                                                {user.firstname?.[0] || user.email[0]}
                                            </div>
                                            <div className="flex flex-col min-w-0">
                                                <p className="font-black text-gray-900 text-sm tracking-tight leading-tight group-hover:text-[#99334C] transition-colors">
                                                    {user.firstname} {user.lastname}
                                                </p>
                                                <p className="text-[10px] text-gray-400 font-bold truncate lowercase mt-0.5 tracking-tight">
                                                    {user.email}
                                                </p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-8 py-5">
                                        <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border font-bold text-[9px] uppercase tracking-wider shadow-sm ${user.role === 'admin'
                                            ? 'bg-purple-50 text-purple-600 border-purple-100 shadow-purple-100/50'
                                            : 'bg-blue-50 text-blue-600 border-blue-100 shadow-blue-100/50'
                                            }`}>
                                            <Shield size={10} aria-hidden="true" />
                                            {user.role === 'admin' || user.role === 'user' ? t(`roles.${user.role}`) : user.role}
                                        </div>
                                    </td>
                                    <td className="px-8 py-5">
                                        <div className="flex flex-col gap-1">
                                            <p className="text-xs font-black text-gray-600 tracking-tight">
                                                {t('workspaces', { count: user.projectsCount || 0 })}
                                            </p>
                                            <div className="flex gap-1.5 items-center">
                                                <div aria-hidden="true" className="h-1 w-8 bg-gray-100 rounded-full overflow-hidden">
                                                    <div className="h-full bg-emerald-500" style={{ width: `${Math.min((user.marketplaceCount || 0) * 10, 100)}%` }} />
                                                </div>
                                                <p className="text-[9px] text-gray-400 font-bold uppercase tracking-widest">{t('publishedCount', { count: user.marketplaceCount || 0 })}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-8 py-5">
                                        <p className="text-xs font-bold text-gray-500 flex items-center gap-2.5">
                                            <Clock size={14} className="text-gray-300 group-hover:text-[#99334C]/40 transition-colors" aria-hidden="true" />
                                            <span className="group-hover:text-gray-900 transition-colors">
                                                {new Date(user.created_at).toLocaleDateString(locale, {
                                                    day: '2-digit',
                                                    month: 'long',
                                                    year: 'numeric'
                                                })}
                                            </span>
                                        </p>
                                    </td>
                                    <td className="px-8 py-5 text-right">
                                        {/* Visibles au survol de la ligne ET dès qu'un bouton reçoit le focus clavier (sinon inaccessibles sans souris) */}
                                        <div className="flex items-center justify-end gap-3 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-300">
                                            <button
                                                type="button"
                                                onClick={() => setConfirmModal({ isOpen: true, type: 'role', userId: user.user_id, currentRole: user.role })}
                                                className={`flex items-center gap-2 px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all shadow-sm border ${user.role === 'admin'
                                                    ? 'bg-white text-gray-500 hover:text-blue-600 border-gray-100 hover:border-blue-100 hover:shadow-blue-600/5'
                                                    : 'bg-white text-gray-500 hover:text-purple-600 border-gray-100 hover:border-purple-100 hover:shadow-purple-600/5'
                                                    }`}
                                                title={user.role === 'admin' ? t('demoteTitle') : t('promoteTitle')}
                                                aria-label={`${user.role === 'admin' ? t('demoteTitle') : t('promoteTitle')} : ${user.firstname || ''} ${user.lastname || ''}`.trim()}
                                            >
                                                <UserCheck size={13} aria-hidden="true" />
                                                <span>{user.role === 'admin' ? t('demote') : t('promote')}</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="p-2.5 text-gray-300 hover:text-rose-500 hover:bg-rose-50 rounded-2xl transition-all hover:scale-110 active:scale-90 disabled:opacity-40"
                                                disabled={authUser?.user_id === user.user_id}
                                                title={authUser?.user_id === user.user_id ? t('cannotDeleteSelf') : t('delete')}
                                                aria-label={authUser?.user_id === user.user_id ? t('cannotDeleteSelf') : `${t('delete')} : ${user.firstname || ''} ${user.lastname || ''}`.trim()}
                                                onClick={() =>
                                                    setConfirmModal({
                                                        isOpen: true,
                                                        type: 'delete',
                                                        userId: user.user_id,
                                                        label: `${user.firstname || ''} ${user.lastname || ''}`.trim() || user.email,
                                                    })
                                                }
                                            >
                                                <Trash2 size={18} aria-hidden="true" />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {filteredUsers.length === 0 && (
                    <div className="px-8 py-32 flex flex-col items-center justify-center text-center gap-4">
                        <Users size={64} className="text-gray-100" aria-hidden="true" />
                        <div>
                            <p className="text-sm font-black text-gray-400">{t('noMatch')}</p>
                            <p className="text-[11px] text-gray-300 font-bold uppercase tracking-widest mt-1">{t('checkCriteria')}</p>
                        </div>
                    </div>
                )}
            </div>

            <ConfirmationModal
                isOpen={!!confirmModal}
                onClose={() => setConfirmModal(null)}
                onConfirm={handleConfirm}
                title={
                    confirmModal?.type === 'delete'
                        ? t('confirm.deleteTitle')
                        : confirmModal?.currentRole === 'admin'
                            ? t('confirm.demoteTitle')
                            : t('confirm.promoteTitle')
                }
                message={
                    confirmModal?.type === 'delete'
                        ? t('confirm.deleteMessage', { name: confirmModal.label })
                        : confirmModal?.currentRole === 'admin'
                            ? t('confirm.demoteMessage')
                            : t('confirm.promoteMessage')
                }
                cancelText={t('confirm.cancel')}
                confirmText={
                    confirmModal?.type === 'delete'
                        ? t('delete')
                        : confirmModal?.currentRole === 'admin'
                            ? t('demote')
                            : t('promote')
                }
                variant={
                    confirmModal?.type === 'delete' || confirmModal?.currentRole === 'admin'
                        ? 'warning'
                        : 'info'
                }
            />
        </div>
    );
}
