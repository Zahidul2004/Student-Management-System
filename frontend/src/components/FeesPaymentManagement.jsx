import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard,
  Calculator,
  Plus,
  Edit3,
  Trash2,
  ShieldCheck,
  FileText,
  Landmark,
  CheckCircle2,
  X,
  Save
} from 'lucide-react';
import { feesAPI } from '../services/api';

const DEPARTMENTS = [
  'Computer Science',
  'Electrical Engineering',
  'Business Administration',
  'Civil Engineering',
  'Mathematics & Physics',
  'Arts & Humanities'
];

function formatMoney(val) {
  return Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export default function FeesPaymentManagement({ showNotification, userRole = 'student' }) {
  const isAdmin = userRole === 'admin';
  const [programmes, setProgrammes] = useState([]);
  const [instructions, setInstructions] = useState(null);
  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(true);

  // Interactive Credit Fee Estimator
  const [calcProgrammeId, setCalcProgrammeId] = useState('');
  const [calcCredits, setCalcCredits] = useState(15);
  const [calcMonths, setCalcMonths] = useState(6);

  // Programme Fee Modal (Admin)
  const [progModalOpen, setProgModalOpen] = useState(false);
  const [editingProg, setEditingProg] = useState(null);
  const [progForm, setProgForm] = useState({
    programme_name: '',
    department: 'Computer Science',
    total_credits: 140,
    per_credit_fee: 2500,
    duration_months: 48,
    admission_fee: 15000,
    registration_fee: 5000,
    campus_activities_monthly: 500
  });

  // Guidelines Edit Modal (Admin)
  const [guidelineModal, setGuidelineModal] = useState(null); // 'instructions' | 'policy' | null
  const [instForm, setInstForm] = useState({ methodsText: '', procedureText: '', accountJson: '' });
  const [policyForm, setPolicyForm] = useState({ deadlines: '', installment_rules: '', late_payment: '', refund_policy: '' });

  const loadFees = useCallback(async () => {
    setLoading(true);
    try {
      const res = await feesAPI.getAll();
      const progs = res.data?.programmes || [];
      setProgrammes(progs);
      setInstructions(res.data?.instructions || null);
      setPolicy(res.data?.policy || null);
      if (progs.length > 0 && !calcProgrammeId) {
        setCalcProgrammeId(String(progs[0].id));
      }
    } catch (err) {
      showNotification(err.message || 'Failed to load fee structure.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showNotification, calcProgrammeId]);

  useEffect(() => {
    loadFees();
  }, [loadFees]);

  const openAddProg = () => {
    setEditingProg(null);
    setProgForm({
      programme_name: '',
      department: 'Computer Science',
      total_credits: 140,
      per_credit_fee: 2500,
      duration_months: 48,
      admission_fee: 15000,
      registration_fee: 5000,
      campus_activities_monthly: 500
    });
    setProgModalOpen(true);
  };

  const openEditProg = (p) => {
    setEditingProg(p);
    setProgForm({
      programme_name: p.programme_name,
      department: p.department,
      total_credits: p.total_credits,
      per_credit_fee: p.per_credit_fee,
      duration_months: p.duration_months,
      admission_fee: p.admission_fee,
      registration_fee: p.registration_fee,
      campus_activities_monthly: p.campus_activities_monthly
    });
    setProgModalOpen(true);
  };

  const handleSaveProg = async (e) => {
    e.preventDefault();
    try {
      if (editingProg) {
        await feesAPI.updateProgramme(editingProg.id, progForm);
        showNotification('Programme fee structure updated!');
      } else {
        await feesAPI.createProgramme(progForm);
        showNotification('Programme fee structure added!');
      }
      setProgModalOpen(false);
      loadFees();
    } catch (err) {
      showNotification(err.message || 'Failed to save programme fee.', 'error');
    }
  };

  const handleDeleteProg = async (p) => {
    if (!window.confirm(`Remove fee structure for "${p.programme_name}"?`)) return;
    try {
      await feesAPI.deleteProgramme(p.id);
      showNotification('Programme fee structure removed.');
      loadFees();
    } catch (err) {
      showNotification(err.message || 'Failed to delete programme fee.', 'error');
    }
  };

  const openEditInstructions = () => {
    const content = instructions?.content || {};
    setInstForm({
      methodsText: (content.methods || []).join('\n'),
      procedureText: (content.procedure || []).join('\n'),
      accountJson: (content.account_details || []).map((a) => `${a.label}: ${a.value}`).join('\n')
    });
    setGuidelineModal('instructions');
  };

  const openEditPolicy = () => {
    const content = policy?.content || {};
    setPolicyForm({
      deadlines: content.deadlines || '',
      installment_rules: content.installment_rules || '',
      late_payment: content.late_payment || '',
      refund_policy: content.refund_policy || ''
    });
    setGuidelineModal('policy');
  };

  const handleSaveInstructions = async (e) => {
    e.preventDefault();
    const methods = instForm.methodsText.split('\n').map((l) => l.trim()).filter(Boolean);
    const procedure = instForm.procedureText.split('\n').map((l) => l.trim()).filter(Boolean);
    const account_details = instForm.accountJson
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const idx = line.indexOf(':');
        if (idx === -1) return { label: 'Detail', value: line };
        return { label: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
      });
    try {
      await feesAPI.updateGuideline('payment_instructions', {
        title: 'Payment Instructions',
        content: { methods, procedure, account_details }
      });
      showNotification('Payment instructions updated!');
      setGuidelineModal(null);
      loadFees();
    } catch (err) {
      showNotification(err.message || 'Failed to update payment instructions.', 'error');
    }
  };

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    try {
      await feesAPI.updateGuideline('payment_policy', {
        title: 'Payment Policy',
        content: policyForm
      });
      showNotification('Payment policy updated!');
      setGuidelineModal(null);
      loadFees();
    } catch (err) {
      showNotification(err.message || 'Failed to update payment policy.', 'error');
    }
  };

  // Live preview inside modal
  const previewTotalCredit = (Number(progForm.total_credits) || 0) * (Number(progForm.per_credit_fee) || 0);
  const previewMonthlyInstallment = previewTotalCredit / Math.max(1, Number(progForm.duration_months) || 48);

  // Interactive Calculator
  const selectedCalcProg = programmes.find((p) => String(p.id) === String(calcProgrammeId)) || programmes[0];
  const calcPerCredit = Number(selectedCalcProg?.per_credit_fee || 0);
  const calcSemesterCreditTotal = calcPerCredit * (Number(calcCredits) || 0);
  const calcSemesterMonthly = calcSemesterCreditTotal / Math.max(1, Number(calcMonths) || 6);
  const calcTotalMonthlyWithActivities = calcSemesterMonthly + Number(selectedCalcProg?.campus_activities_monthly || 0);

  const instContent = instructions?.content || {};
  const polContent = policy?.content || {};

  return (
    <div className="panel-section">
      {/* Header Banner */}
      <div className="welcome-banner">
        <div className="banner-text">
          <h2>Fees &amp; Payment Management</h2>
          <p>
            Credit-system based Programme Fee Structure, interactive semester installment calculator, payment instructions, and official payment policies.
          </p>
        </div>
        <div className="banner-actions">
          {isAdmin && (
            <button className="btn btn-primary" onClick={openAddProg}>
              <Plus size={18} />
              <span>Add Programme Fee</span>
            </button>
          )}
        </div>
      </div>

      {/* Programme Fee Structure Table */}
      <div className="dash-card" style={{ marginBottom: '1.5rem' }}>
        <div className="dash-card-header">
          <div className="title-with-icon">
            <CreditCard size={20} className="text-primary" />
            <h3>Programme Fee Structure</h3>
          </div>
          <span className="badge badge-neutral">Credit-Based Calculation</span>
        </div>

        <div className="dash-card-body" style={{ padding: 0 }}>
          <div className="table-responsive" style={{ border: 'none', boxShadow: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Programme Name</th>
                  <th>Admission Fee (One Time)</th>
                  <th>Registration Fee (One Time)</th>
                  <th>Campus Activities (Per Month)</th>
                  <th>Monthly Installment of Credit Fees</th>
                  {isAdmin && <th className="text-center">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 5} className="text-center py-8">
                      <div className="loading-spinner-box">
                        <div className="spinner"></div>
                        <p>Loading fee structure...</p>
                      </div>
                    </td>
                  </tr>
                ) : programmes.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 5} className="text-center py-8">
                      <p className="empty-text">No programme fee structures configured yet.</p>
                    </td>
                  </tr>
                ) : (
                  programmes.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="dept-cell-title">{p.programme_name}</div>
                        <div className="course-cell-sub">
                          {p.department} • {p.total_credits} Credits @ {formatMoney(p.per_credit_fee)}/cr ({p.duration_months} mos)
                        </div>
                      </td>
                      <td className="font-mono">{formatMoney(p.admission_fee)}</td>
                      <td className="font-mono">{formatMoney(p.registration_fee)}</td>
                      <td className="font-mono">{formatMoney(p.campus_activities_monthly)}</td>
                      <td>
                        <strong className="text-primary font-mono">{formatMoney(p.monthly_credit_installment)}</strong>
                        <div className="course-cell-sub">
                          Total Credit Fee: {formatMoney(p.total_credit_fee)} ÷ {p.duration_months} mos
                        </div>
                      </td>
                      {isAdmin && (
                        <td>
                          <div className="table-actions">
                            <button
                              className="action-btn btn-edit"
                              title="Update Fee Structure"
                              onClick={() => openEditProg(p)}
                            >
                              <Edit3 size={16} />
                            </button>
                            <button
                              className="action-btn btn-delete"
                              title="Remove Programme Fee"
                              onClick={() => handleDeleteProg(p)}
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Interactive Credit Fee Calculator */}
      {selectedCalcProg && (
        <div className="dash-card" style={{ marginBottom: '1.5rem' }}>
          <div className="dash-card-header">
            <div className="title-with-icon">
              <Calculator size={20} className="text-primary" />
              <h3>Credit System Installment Estimator</h3>
            </div>
            <span className="badge badge-active">
              {formatMoney(selectedCalcProg.per_credit_fee)} per Credit
            </span>
          </div>
          <div className="dash-card-body">
            <div className="fee-calc-grid">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Programme</label>
                <select
                  value={selectedCalcProg.id}
                  onChange={(e) => setCalcProgrammeId(e.target.value)}
                >
                  {programmes.map((p) => (
                    <option key={p.id} value={p.id}>{p.programme_name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Enrolled Semester Credits</label>
                <input
                  type="number"
                  min="1"
                  max="40"
                  step="0.5"
                  value={calcCredits}
                  onChange={(e) => setCalcCredits(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Installment Months in Semester</label>
                <input
                  type="number"
                  min="1"
                  max="12"
                  value={calcMonths}
                  onChange={(e) => setCalcMonths(e.target.value)}
                />
              </div>
              <div className="fee-calc-result">
                <span className="fee-calc-label">Monthly Credit + Campus Fee</span>
                <strong className="fee-calc-value">{formatMoney(calcTotalMonthlyWithActivities)}</strong>
                <span className="fee-calc-sub">
                  Credit Fee: {formatMoney(calcSemesterCreditTotal)} ({formatMoney(calcSemesterMonthly)}/mo) + Activities: {formatMoney(selectedCalcProg.campus_activities_monthly)}/mo
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Side-by-Side: Left = Payment Instructions | Right = Payment Policy */}
      <div className="fees-two-col">
        {/* Left Side: Payment Instructions */}
        <div className="dash-card fee-guideline-card">
          <div className="dash-card-header">
            <div className="title-with-icon">
              <Landmark size={20} className="text-primary" />
              <h3>Payment Instructions</h3>
            </div>
            {isAdmin && (
              <button className="btn btn-secondary btn-sm" onClick={openEditInstructions}>
                <Edit3 size={14} /> Edit
              </button>
            )}
          </div>
          <div className="dash-card-body fee-guideline-body">
            <div className="guideline-block">
              <h4>Payment Methods</h4>
              <ul className="guideline-list">
                {(instContent.methods || []).map((m, idx) => (
                  <li key={idx}><CheckCircle2 size={15} className="guideline-icon" /><span>{m}</span></li>
                ))}
              </ul>
            </div>

            <div className="guideline-block">
              <h4>Payment Procedure</h4>
              <ol className="guideline-steps">
                {(instContent.procedure || []).map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            </div>

            {(instContent.account_details || []).length > 0 && (
              <div className="guideline-block">
                <h4>Payment Account Details</h4>
                <div className="account-details-box">
                  {instContent.account_details.map((acc, idx) => (
                    <div key={idx} className="account-row">
                      <span className="account-label">{acc.label}:</span>
                      <span className="account-val">{acc.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: Payment Policy */}
        <div className="dash-card fee-guideline-card">
          <div className="dash-card-header">
            <div className="title-with-icon">
              <ShieldCheck size={20} className="text-primary" />
              <h3>Payment Policy</h3>
            </div>
            {isAdmin && (
              <button className="btn btn-secondary btn-sm" onClick={openEditPolicy}>
                <Edit3 size={14} /> Edit
              </button>
            )}
          </div>
          <div className="dash-card-body fee-guideline-body">
            <div className="policy-item">
              <h4><FileText size={15} /> Payment Deadlines</h4>
              <p>{polContent.deadlines}</p>
            </div>
            <div className="policy-item">
              <h4><Calculator size={15} /> Installment Rules</h4>
              <p>{polContent.installment_rules}</p>
            </div>
            <div className="policy-item">
              <h4><ShieldCheck size={15} /> Late Payment Policy</h4>
              <p>{polContent.late_payment}</p>
            </div>
            <div className="policy-item">
              <h4><CreditCard size={15} /> Refund Policy</h4>
              <p>{polContent.refund_policy}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Admin Add/Edit Programme Fee Modal */}
      {progModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-window">
            <div className="modal-header">
              <h3>{editingProg ? 'Update Programme Fee Structure' : 'Add Programme Fee Structure'}</h3>
              <button className="modal-close-btn" onClick={() => setProgModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveProg} className="modal-form">
              <div className="form-grid">
                <div className="form-group">
                  <label>Programme Name *</label>
                  <input
                    type="text"
                    required
                    value={progForm.programme_name}
                    onChange={(e) => setProgForm({ ...progForm, programme_name: e.target.value })}
                    placeholder="e.g. B.Sc. in Computer Science & Engineering"
                  />
                </div>
                <div className="form-group">
                  <label>Department *</label>
                  <select
                    value={progForm.department}
                    onChange={(e) => setProgForm({ ...progForm, department: e.target.value })}
                  >
                    {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Total Programme Credits *</label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    required
                    value={progForm.total_credits}
                    onChange={(e) => setProgForm({ ...progForm, total_credits: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Fee Per Credit *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={progForm.per_credit_fee}
                    onChange={(e) => setProgForm({ ...progForm, per_credit_fee: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Programme Duration (Months) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={progForm.duration_months}
                    onChange={(e) => setProgForm({ ...progForm, duration_months: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Admission Fee (One Time) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={progForm.admission_fee}
                    onChange={(e) => setProgForm({ ...progForm, admission_fee: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Registration Fee (One Time) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={progForm.registration_fee}
                    onChange={(e) => setProgForm({ ...progForm, registration_fee: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Campus Activities (Per Month) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={progForm.campus_activities_monthly}
                    onChange={(e) => setProgForm({ ...progForm, campus_activities_monthly: e.target.value })}
                  />
                </div>
              </div>

              <div className="confirm-summary-box" style={{ marginTop: '0.85rem' }}>
                <div><strong>Calculated Total Credit Fee:</strong> {formatMoney(previewTotalCredit)}</div>
                <div><strong>Calculated Monthly Installment of Credit Fees:</strong> {formatMoney(previewMonthlyInstallment)} / month</div>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setProgModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">
                  <Save size={16} />
                  <span>{editingProg ? 'Update Fee Structure' : 'Save Fee Structure'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Payment Instructions Modal */}
      {guidelineModal === 'instructions' && (
        <div className="modal-backdrop">
          <div className="modal-window">
            <div className="modal-header">
              <h3>Edit Payment Instructions</h3>
              <button className="modal-close-btn" onClick={() => setGuidelineModal(null)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSaveInstructions} className="modal-form">
              <div className="form-group">
                <label>Payment Methods (one per line)</label>
                <textarea
                  rows={3}
                  value={instForm.methodsText}
                  onChange={(e) => setInstForm({ ...instForm, methodsText: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ marginTop: '0.75rem' }}>
                <label>Payment Procedure Steps (one step per line)</label>
                <textarea
                  rows={4}
                  value={instForm.procedureText}
                  onChange={(e) => setInstForm({ ...instForm, procedureText: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ marginTop: '0.75rem' }}>
                <label>Payment Account Details (Format: Label: Value, one per line)</label>
                <textarea
                  rows={4}
                  value={instForm.accountJson}
                  onChange={(e) => setInstForm({ ...instForm, accountJson: e.target.value })}
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setGuidelineModal(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary"><Save size={16} /> Save Instructions</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Payment Policy Modal */}
      {guidelineModal === 'policy' && (
        <div className="modal-backdrop">
          <div className="modal-window">
            <div className="modal-header">
              <h3>Edit Payment Policy</h3>
              <button className="modal-close-btn" onClick={() => setGuidelineModal(null)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSavePolicy} className="modal-form">
              <div className="form-group">
                <label>Payment Deadlines</label>
                <textarea
                  rows={2}
                  value={policyForm.deadlines}
                  onChange={(e) => setPolicyForm({ ...policyForm, deadlines: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ marginTop: '0.75rem' }}>
                <label>Installment Rules</label>
                <textarea
                  rows={2}
                  value={policyForm.installment_rules}
                  onChange={(e) => setPolicyForm({ ...policyForm, installment_rules: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ marginTop: '0.75rem' }}>
                <label>Late Payment Policy</label>
                <textarea
                  rows={2}
                  value={policyForm.late_payment}
                  onChange={(e) => setPolicyForm({ ...policyForm, late_payment: e.target.value })}
                />
              </div>
              <div className="form-group" style={{ marginTop: '0.75rem' }}>
                <label>Refund Policy</label>
                <textarea
                  rows={2}
                  value={policyForm.refund_policy}
                  onChange={(e) => setPolicyForm({ ...policyForm, refund_policy: e.target.value })}
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setGuidelineModal(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary"><Save size={16} /> Save Policy</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
