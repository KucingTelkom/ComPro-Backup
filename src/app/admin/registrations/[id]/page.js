'use client';

import { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { formatDate, formatDateTime } from '@/lib/data';
import { ArrowLeft, CheckCircle, XCircle, Download, User, Mail, Phone, Calendar, CreditCard, Brain } from 'lucide-react';
import { createClient } from '@/lib/supabase/browser-client';

export default function RegistrationDetailPage({ params }) {
  const { id } = use(params);
  const router = useRouter();

  const [registration, setRegistration] = useState(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('pending');
  const [showModal, setShowModal] = useState(false);
  const [modalAction, setModalAction] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [generatedPassword, setGeneratedPassword] = useState('');

  useEffect(() => {
    const fetchReg = async () => {
      const supabase = createClient();
      const { data } = await supabase
        .from('registrations')
        .select('*, programs(title, price)')
        .eq('id', id)
        .single();
        
      if (data) {
        setRegistration(data);
        setStatus(data.status);
      }
      setLoading(false);
    };
    fetchReg();
  }, [id]);

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center' }}>Loading data...</div>;
  }

  if (!registration) {
    return (
      <div className="empty-state">
        <h3>Data tidak ditemukan</h3>
        <p>Pendaftaran dengan ID tersebut tidak ada.</p>
      </div>
    );
  }

  const handleAction = (action) => {
    setModalAction(action);
    setShowModal(true);
  };

  const confirmAction = async () => {
    setActionLoading(true);
    
    if (modalAction === 'approve') {
      const res = await fetch('/api/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: registration.id })
      });
      if (res.ok) {
        const result = await res.json();
        setStatus('approved');
        setGeneratedPassword(result.password);
      } else {
        alert('Gagal menyetujui pendaftaran');
      }
    } else {
      const supabase = createClient();
      const { error } = await supabase
        .from('registrations')
        .update({ status: 'rejected' })
        .eq('id', registration.id);
        
      if (!error) setStatus('rejected');
    }
    
    setActionLoading(false);
    setShowModal(false);
  };

  return (
    <div className="animate-fadeIn">
      <button
        onClick={() => router.back()}
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)',
          fontSize: 'var(--text-sm)', color: 'var(--neutral-500)', marginBottom: 'var(--space-6)',
          background: 'none', border: 'none', cursor: 'pointer', padding: 0
        }}
      >
        <ArrowLeft size={16} /> Kembali ke Daftar Pendaftaran
      </button>

      <div className="dashboard-header">
        <div>
          <h1>Detail Pendaftaran</h1>
          <p>Data pendaftaran #{registration.id}</p>
        </div>
        <span className={`badge badge-${status}`} style={{ fontSize: 'var(--text-base)', padding: '4px 16px' }}>
          {status === 'pending' ? '⏳ Pending' : status === 'approved' ? '✓ Disetujui' : '✕ Ditolak'}
        </span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--space-6)' }}>
        {/* Main Info */}
        <div className="card" style={{ padding: 'var(--space-8)' }}>
          <h3 style={{ fontFamily: 'var(--font-sans)', marginBottom: 'var(--space-6)' }}>Informasi Pendaftar</h3>
          
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--neutral-400)', marginBottom: 4 }}>
                <User size={14} /> Nama Lengkap
              </div>
              <div style={{ fontWeight: 600, fontSize: 'var(--text-md)' }}>{registration.full_name}</div>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--neutral-400)', marginBottom: 4 }}>
                <Mail size={14} /> Email
              </div>
              <div style={{ fontWeight: 600 }}>{registration.email}</div>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--neutral-400)', marginBottom: 4 }}>
                <Phone size={14} /> Nomor Telepon
              </div>
              <div style={{ fontWeight: 600 }}>{registration.phone}</div>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--neutral-400)', marginBottom: 4 }}>
                <Calendar size={14} /> Tanggal Daftar
              </div>
              <div style={{ fontWeight: 600, fontFamily: 'var(--font-mono)', fontSize: 'var(--text-sm)' }}>
                {formatDateTime(registration.created_at)}
              </div>
            </div>
          </div>

          <div style={{ marginTop: 'var(--space-6)', paddingTop: 'var(--space-6)', borderTop: '1px solid var(--cream-100)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--neutral-400)', marginBottom: 4 }}>
              <CreditCard size={14} /> Program Dipilih
            </div>
            <div style={{ fontWeight: 600, fontSize: 'var(--text-md)' }}>{registration.programs?.title || '-'} {registration.requested_sessions ? `(${registration.requested_sessions} Sesi)` : ''}</div>
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--neutral-500)', marginTop: 2 }}>
              {registration.requested_sessions && registration.programs?.single_pack_price 
                ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(registration.requested_sessions * registration.programs.single_pack_price)
                : registration.programs ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(registration.programs.price || 0) : '-'}
            </div>
          </div>

          {/* Pre-Test Results Section */}
          <div style={{ marginTop: 'var(--space-6)', paddingTop: 'var(--space-6)', borderTop: '1px solid var(--cream-100)' }}>
            <h3 style={{ fontFamily: 'var(--font-sans)', marginBottom: 'var(--space-4)', fontSize: 'var(--text-base)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Brain size={18} style={{ color: 'var(--primary)' }} /> Hasil Pre-Test
            </h3>
            {registration.pretest_status === 'selesai' ? (
              <div style={{
                background: 'rgba(139,115,85,0.04)',
                border: '1px solid var(--cream-200)',
                borderRadius: 'var(--radius-lg)',
                padding: 'var(--space-4)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-2)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 'var(--text-sm)', color: 'var(--neutral-500)' }}>Skor Pre-Test:</span>
                  <strong style={{
                    fontSize: 'var(--text-md)',
                    color: registration.pretest_score >= 80 ? '#16a34a' : registration.pretest_score >= 60 ? '#ca8a04' : '#dc2626'
                  }}>
                    {registration.pretest_score} / 100
                  </strong>
                </div>
                {registration.pretest_detail && (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 'var(--text-sm)', color: 'var(--neutral-500)' }}>Benar:</span>
                      <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>
                        {registration.pretest_detail.jumlahBenar} dari {registration.pretest_detail.jumlahSoal} Soal
                      </span>
                    </div>
                    {registration.pretest_detail.waktuSelesai && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 'var(--text-sm)', color: 'var(--neutral-500)' }}>Waktu Selesai:</span>
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--neutral-500)' }}>
                          {new Date(registration.pretest_detail.waktuSelesai).toLocaleString('id-ID')}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div style={{ padding: 'var(--space-3)', background: 'var(--cream-50)', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)', color: 'var(--neutral-400)', textAlign: 'center' }}>
                Belum mengerjakan Pre-Test
              </div>
            )}
          </div>
        </div>

        {/* Payment Proof & Actions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            <h3 style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-base)', marginBottom: 'var(--space-4)' }}>
              Bukti Pembayaran
            </h3>
            <div style={{
              background: 'var(--cream-100)', borderRadius: 'var(--radius-lg)',
              height: 200, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 'var(--space-2)',
              color: 'var(--neutral-400)', overflow: 'hidden'
            }}>
              {registration.payment_proof_url ? (
                <img 
                  src={registration.payment_proof_url} 
                  alt="Bukti Pembayaran" 
                  style={{ width: '100%', height: '100%', objectFit: 'contain', background: '#f8f9fa' }} 
                  onError={(e) => {
                    e.target.style.display = 'none';
                    e.target.nextSibling.style.display = 'flex';
                  }}
                />
              ) : null}
              <div style={{ display: registration.payment_proof_url ? 'none' : 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <Download size={32} />
                <span style={{ fontSize: 'var(--text-sm)' }}>{registration.payment_proof_url ? 'Gambar tidak dapat dimuat' : 'Tidak ada file'}</span>
              </div>
            </div>
            {registration.payment_proof_url && (
              <a href={registration.payment_proof_url} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm w-full" style={{ marginTop: 'var(--space-3)', display: 'inline-flex', justifyContent: 'center' }}>
                <Download size={14} /> Unduh Bukti
              </a>
            )}
          </div>

          {status === 'pending' && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 style={{ fontFamily: 'var(--font-sans)', fontSize: 'var(--text-base)', marginBottom: 'var(--space-4)' }}>
                Tindakan
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                <button className="btn btn-success w-full" onClick={() => handleAction('approve')}>
                  <CheckCircle size={16} /> Setujui Pendaftaran
                </button>
                <button className="btn btn-danger w-full" onClick={() => handleAction('reject')}>
                  <XCircle size={16} /> Tolak Pendaftaran
                </button>
              </div>
            </div>
          )}

          {status !== 'pending' && (
            <div className="card" style={{ padding: 'var(--space-6)', textAlign: 'center' }}>
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--neutral-500)' }}>
                Pendaftaran ini telah {status === 'approved' ? 'disetujui' : 'ditolak'}. 
              </div>
              {status === 'approved' && generatedPassword && (
                <div style={{ marginTop: 'var(--space-4)', padding: 'var(--space-4)', background: 'rgba(34,197,94,0.1)', borderRadius: 'var(--radius-md)', border: '1px solid rgba(34,197,94,0.3)' }}>
                  <div style={{ fontWeight: 600, color: 'var(--success-dark)', marginBottom: 'var(--space-2)' }}>
                    Akun Siswa Berhasil Dibuat!
                  </div>
                  <div style={{ fontSize: 'var(--text-sm)', marginBottom: 'var(--space-3)' }}>
                    Informasikan email dan password ini ke siswa:
                    <br/><br/>
                    Email: <strong>{registration.email}</strong><br/>
                    Password: <strong>{generatedPassword}</strong>
                  </div>
                  <a
                    href={`https://wa.me/${registration.phone.replace(/[^0-9]/g, '').replace(/^0/, '62')}?text=${encodeURIComponent(`Halo ${registration.full_name},\n\nPendaftaran kamu di La Masia Academy telah disetujui. Berikut adalah informasi akun kamu untuk login ke portal siswa:\n\nEmail: ${registration.email}\nPassword: ${generatedPassword}\n\nSilakan login dan jangan berikan informasi ini kepada orang lain.`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary btn-sm w-full"
                    style={{ background: '#25D366', borderColor: '#25D366', display: 'flex', justifyContent: 'center' }}
                  >
                    Kirim via WhatsApp
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content animate-fadeIn" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginBottom: 'var(--space-4)' }}>
              {modalAction === 'approve' ? 'Setujui Pendaftaran?' : 'Tolak Pendaftaran?'}
            </h2>
            <p style={{ marginBottom: 'var(--space-6)' }}>
              {modalAction === 'approve'
                ? `Pendaftaran atas nama ${registration.full_name} akan disetujui. Akun siswa akan dibuat dengan password otomatis.`
                : `Pendaftaran atas nama ${registration.full_name} akan ditolak.`
              }
            </p>
            <div style={{ display: 'flex', gap: 'var(--space-3)', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setShowModal(false)} disabled={actionLoading}>Batal</button>
              <button
                className={`btn ${modalAction === 'approve' ? 'btn-success' : 'btn-danger'}`}
                onClick={confirmAction}
                disabled={actionLoading}
              >
                {actionLoading ? 'Memproses...' : (modalAction === 'approve' ? 'Ya, Setujui' : 'Ya, Tolak')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
