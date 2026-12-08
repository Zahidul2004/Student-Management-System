const PDFDocument = require('pdfkit');

/**
 * Draws the Student Management System emblem on a PDF page.
 */
function drawSystemLogo(doc, x, y, radius = 26) {
  doc.save();
  // Outer ring
  doc.circle(x, y, radius).lineWidth(2).strokeColor('#1e1b4b').fillAndStroke('#eef2ff', '#1e1b4b');
  // Inner ring
  doc.circle(x, y, radius - 4).lineWidth(0.8).strokeColor('#4f46e5').stroke();
  // Crest motif
  doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#1e1b4b');
  doc.text('SMS', x - 14, y - 6, { width: 28, align: 'center' });
  doc.font('Helvetica').fontSize(5).fillColor('#4338ca');
  doc.text('ACADEMIC', x - 18, y + 7, { width: 36, align: 'center' });
  doc.restore();
}

/**
 * Draws header banner and student info box. Returns Y coordinate after metadata box.
 */
function drawTranscriptHeader(doc, data, docTitle) {
  const { student, transcript_meta: meta } = data;
  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const startX = doc.page.margins.left;
  let y = doc.page.margins.top;

  // Logo + System Name
  drawSystemLogo(doc, startX + 32, y + 30, 26);

  doc.font('Helvetica-Bold').fontSize(17).fillColor('#1e1b4b')
    .text((meta.institution || 'Student Management System').toUpperCase(), startX + 70, y + 4, {
      width: pageWidth - 70,
      align: 'center'
    });

  doc.font('Helvetica-Bold').fontSize(9).fillColor('#4338ca')
    .text('OFFICE OF THE REGISTRAR & CONTROLLER OF EXAMINATIONS', startX + 70, y + 26, {
      width: pageWidth - 70,
      align: 'center'
    });

  doc.font('Helvetica').fontSize(8).fillColor('#64748b')
    .text('Academic & Examination Administration  •  Official Electronic Record', startX + 70, y + 39, {
      width: pageWidth - 70,
      align: 'center'
    });

  // Title banner
  y += 62;
  doc.roundedRect(startX + pageWidth / 2 - 125, y, 250, 20, 4).fill('#1e1b4b');
  doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#ffffff')
    .text(docTitle, startX + pageWidth / 2 - 125, y + 5, { width: 250, align: 'center' });

  // Horizontal divider
  y += 28;
  doc.moveTo(startX, y).lineTo(startX + pageWidth, y).lineWidth(1.2).strokeColor('#0f172a').stroke();

  // Student Metadata Grid
  y += 10;
  const boxHeight = 76;
  doc.roundedRect(startX, y, pageWidth, boxHeight, 4).fillAndStroke('#f8fafc', '#cbd5e1');

  const col1X = startX + 12;
  const col2X = startX + pageWidth / 2 + 12;
  const rowGap = 16;

  const drawMetaRow = (rx, ry, label, value, boldVal = false) => {
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#64748b').text(label, rx, ry, { width: 92 });
    doc.font(boldVal ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor('#0f172a')
      .text(String(value || 'N/A'), rx + 94, ry, { width: pageWidth / 2 - 114, ellipsis: true });
  };

  drawMetaRow(col1X, y + 10, 'Student Name:', student.name, true);
  drawMetaRow(col1X, y + 10 + rowGap, 'Student ID:', student.student_id, true);
  drawMetaRow(col1X, y + 10 + rowGap * 2, 'Department:', student.department);
  drawMetaRow(col1X, y + 10 + rowGap * 3, 'Program:', student.program || student.course);

  drawMetaRow(col2X, y + 10, 'Batch:', student.batch || 'Batch-2026');
  drawMetaRow(col2X, y + 10 + rowGap, 'Document ID:', meta.transcript_id);
  drawMetaRow(col2X, y + 10 + rowGap * 2, 'Issue Date:', meta.issue_date);
  drawMetaRow(col2X, y + 10 + rowGap * 3, 'Academic Status:', `${student.status} (${meta.academic_standing})`, true);

  return y + boxHeight + 14;
}

/**
 * Draws a single semester table with Course Code, Title, Credits, Marks, Letter Grade, Grade Point.
 */
function drawSemesterTable(doc, sem, startY) {
  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const startX = doc.page.margins.left;
  let y = startY;

  // Page break guard
  const estimatedHeight = 46 + (sem.courses.length * 20) + 18;
  if (y + estimatedHeight > doc.page.height - 110) {
    doc.addPage();
    y = doc.page.margins.top;
  }

  // Semester header bar
  doc.rect(startX, y, pageWidth, 22).fillAndStroke('#e2e8f0', '#cbd5e1');
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#1e293b')
    .text(`${sem.semester_name}  (${sem.academic_session || sem.academic_year})`, startX + 8, y + 6, { width: pageWidth * 0.52 });

  doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#1e1b4b')
    .text(
      `Attempted: ${sem.credits_attempted}  |  Earned: ${sem.credits_earned}  |  SGPA: ${sem.sgpa}`,
      startX + pageWidth * 0.48,
      y + 6.5,
      { width: pageWidth * 0.52 - 8, align: 'right' }
    );

  y += 22;

  // Columns
  const cols = [
    { title: 'Code', width: 64, align: 'left' },
    { title: 'Course Title', width: pageWidth - 64 - 46 - 72 - 58 - 62, align: 'left' },
    { title: 'Credits', width: 46, align: 'center' },
    { title: 'Marks', width: 72, align: 'center' },
    { title: 'Grade', width: 58, align: 'center' },
    { title: 'Point', width: 62, align: 'center' }
  ];

  // Table header row
  doc.rect(startX, y, pageWidth, 18).fillAndStroke('#f8fafc', '#cbd5e1');
  let cx = startX;
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#475569');
  for (const col of cols) {
    doc.text(col.title, cx + 4, y + 5, { width: col.width - 8, align: col.align });
    cx += col.width;
  }
  y += 18;

  // Course rows
  for (let i = 0; i < sem.courses.length; i++) {
    const c = sem.courses[i];
    if (y + 20 > doc.page.height - 90) {
      doc.addPage();
      y = doc.page.margins.top;
    }
    const bg = i % 2 === 0 ? '#ffffff' : '#f8fafc';
    doc.rect(startX, y, pageWidth, 19).fillAndStroke(bg, '#e2e8f0');

    const marksText = c.marks_obtained !== null && c.marks_obtained !== undefined
      ? `${Number(c.marks_obtained)} / ${Number(c.total_marks || 100)}`
      : '—';
    const titleWithTag = c.attempt_type && c.attempt_type !== 'Regular'
      ? `${c.course_name} (${c.attempt_type})`
      : c.course_name;

    const vals = [
      c.course_code,
      titleWithTag,
      Number(c.credits).toFixed(1),
      marksText,
      c.grade_letter,
      Number(c.grade_point).toFixed(2)
    ];

    cx = startX;
    for (let k = 0; k < cols.length; k++) {
      doc.font(k === 0 || k === 4 || k === 5 ? 'Helvetica-Bold' : 'Helvetica')
        .fontSize(8.2)
        .fillColor(c.grade_letter === 'F' ? '#b91c1c' : '#0f172a')
        .text(String(vals[k]), cx + 4, y + 5, { width: cols[k].width - 8, align: cols[k].align, ellipsis: true });
      cx += cols[k].width;
    }
    y += 19;
  }

  return y + 12;
}

/**
 * Draws cumulative summary, grading scale legend, and signatures.
 */
function drawTranscriptFooter(doc, data, startY) {
  const { transcript_meta: meta, grading_scale: scale = [] } = data;
  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const startX = doc.page.margins.left;
  let y = startY;

  if (y + 150 > doc.page.height - doc.page.margins.bottom) {
    doc.addPage();
    y = doc.page.margins.top;
  }

  // Cumulative Summary Box
  doc.roundedRect(startX, y, pageWidth, 48, 4).fillAndStroke('#eef2ff', '#a5b4fc');
  const boxW = pageWidth / 4;
  const stats = [
    ['CREDITS ATTEMPTED', meta.cumulative_credits_attempted],
    ['CREDITS EARNED', meta.cumulative_credits_earned],
    ['OVERALL CGPA', `${meta.cgpa} / 4.00`],
    ['ACADEMIC STANDING', meta.academic_standing]
  ];

  stats.forEach(([label, val], idx) => {
    const sx = startX + idx * boxW;
    doc.font('Helvetica-Bold').fontSize(7.2).fillColor('#4338ca')
      .text(label, sx + 6, y + 10, { width: boxW - 12, align: 'center' });
    doc.font('Helvetica-Bold').fontSize(idx === 2 ? 12 : 9.5).fillColor('#1e1b4b')
      .text(String(val || '—'), sx + 6, y + 23, { width: boxW - 12, align: 'center' });
  });

  y += 60;

  // Grading Scale Legend
  if (scale.length > 0) {
    const legendText = scale
      .map((g) => `${g.grade_letter} (${Number(g.min_percentage)}-${Number(g.max_percentage)}%, ${Number(g.grade_point).toFixed(2)})`)
      .join(' • ');
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#334155').text('Grading Scale: ', startX, y, { continued: true });
    doc.font('Helvetica').fontSize(7.2).fillColor('#64748b').text(legendText, { width: pageWidth });
    y = doc.y + 24;
  } else {
    y += 20;
  }

  // Signature lines
  const sigY = Math.max(y + 16, doc.page.height - 95);
  doc.moveTo(startX + 10, sigY).lineTo(startX + 170, sigY).lineWidth(1).strokeColor('#475569').stroke();
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#334155')
    .text('Academic Registrar', startX + 10, sigY + 5, { width: 160, align: 'center' });

  // Official Stamp
  doc.circle(startX + pageWidth / 2, sigY - 10, 26).lineWidth(1).dash(3, { space: 2 }).strokeColor('#94a3b8').stroke();
  doc.undash();
  doc.font('Helvetica-Bold').fontSize(6.5).fillColor('#64748b')
    .text('OFFICIAL SEAL\nSMS PORTAL', startX + pageWidth / 2 - 26, sigY - 18, { width: 52, align: 'center' });

  doc.moveTo(startX + pageWidth - 170, sigY).lineTo(startX + pageWidth - 10, sigY).lineWidth(1).strokeColor('#475569').stroke();
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#334155')
    .text('Controller of Examinations', startX + pageWidth - 170, sigY + 5, { width: 160, align: 'center' });

  doc.font('Helvetica-Oblique').fontSize(7).fillColor('#94a3b8')
    .text(
      'Generated electronically by Student Management System — Academic & Exam Administration. Valid with official seal.',
      startX,
      sigY + 24,
      { width: pageWidth, align: 'center' }
    );
}

/**
 * Renders one student's transcript or semester report card onto an existing PDFDocument.
 */
function renderStudentAcademicDocument(doc, data, { mode = 'transcript', semesterId = null } = {}) {
  const isReportCard = mode === 'report_card' && semesterId;
  const docTitle = isReportCard ? 'SEMESTER ACADEMIC REPORT CARD' : 'OFFICIAL ACADEMIC TRANSCRIPT';

  let y = drawTranscriptHeader(doc, data, docTitle);

  const targetSemesters = isReportCard
    ? (data.semesters || []).filter((s) => String(s.semester_id) === String(semesterId))
    : (data.semesters || []);

  if (targetSemesters.length === 0) {
    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    doc.font('Helvetica').fontSize(10).fillColor('#64748b')
      .text('No course or grade records found for the selected academic term.', doc.page.margins.left, y + 10, {
        width: pageWidth,
        align: 'center'
      });
    y += 40;
  } else {
    for (const sem of targetSemesters) {
      y = drawSemesterTable(doc, sem, y);
    }
  }

  drawTranscriptFooter(doc, data, y);
}

/**
 * Generates a PDF Buffer for a single student or a batch of students.
 */
function generateAcademicPDFBuffer(recordsList, options = { mode: 'transcript', semesterId: null }) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 40,
        info: {
          Title: options.mode === 'report_card' ? 'Student Management System Report Card' : 'Student Management System Official Transcript',
          Author: 'Student Management System Controller of Examinations'
        }
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      recordsList.forEach((data, idx) => {
        if (idx > 0) doc.addPage();
        renderStudentAcademicDocument(doc, data, options);
      });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generateAcademicPDFBuffer };
