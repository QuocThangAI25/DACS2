import ExcelJS from "exceljs";
import * as repository from "../repository/gradebook.repository.js";
import { requireClassAccess } from "./authorization.service.js";
import { isClassMentor } from "../utils/accessHelper.js";
import { serviceAction } from "../utils/serviceHelper.js";

const STATUS_TEXT = {
  NONE: "Chưa nộp", MISSING: "Quá hạn – chưa nộp", DRAFT: "Nháp", SUBMITTED: "Chờ chấm",
  RETURNED: "Cần sửa", REVIEWED: "Đã chấm", GRADED: "Đã chấm",
};

/** Bảng điểm: học viên × bài tập. Chỉ Admin và mentor của lớp */
const getGradebook = serviceAction(async (classId, actor) => {
  const classroom = await requireClassAccess(actor, classId, true);
  const [members, assignments, submissions] = await Promise.all([
    repository.findMembers(classId), repository.findAssignments(classId), repository.findSubmissions(classId),
  ]);
  // Các mentor cũng nằm trong danh sách thành viên lớp nhưng không phải người làm bài
  const students = members.filter((m) => !isClassMentor(classroom, m.id));
  const byKey = new Map(submissions.map((s) => [`${s.assignment_id}:${s.member_id}`, s]));
  const now = new Date();
  const maxTotal = assignments.reduce((sum, a) => sum + Number(a.maximum_score), 0);

  const rows = students.map((m) => {
    let total = 0;
    let graded = 0;
    const cells = assignments.map((a) => {
      const s = byKey.get(`${a.id}:${m.id}`);
      const overdue = a.deadline && new Date(a.deadline) < now;
      if (!s) return { assignmentId: a.id, status: overdue ? "MISSING" : "NONE", score: null };
      const isGraded = ["REVIEWED", "GRADED"].includes(s.status) && s.score !== null;
      if (isGraded) { total += Number(s.score); graded += 1; }
      return {
        assignmentId: a.id, submissionId: s.id, status: s.status === "DRAFT" && overdue ? "MISSING" : s.status,
        score: isGraded ? Number(s.score) : null, submittedAt: s.submitted_at,
        late: Boolean(a.deadline && s.submitted_at && new Date(s.submitted_at) > new Date(a.deadline)),
        attempts: s.attempts,
      };
    });
    return { member: m, cells, total, graded, percent: maxTotal ? Math.round((total / maxTotal) * 1000) / 10 : null };
  });

  const stats = assignments.map((a, i) => {
    const scores = rows.map((r) => r.cells[i].score).filter((v) => v !== null);
    const submitted = rows.filter((r) => ["SUBMITTED", "REVIEWED", "GRADED", "RETURNED"].includes(r.cells[i].status)).length;
    return { assignmentId: a.id, submitted, graded: scores.length, average: scores.length ? Math.round((scores.reduce((x, y) => x + y, 0) / scores.length) * 100) / 100 : null };
  });

  return {
    classroom: { id: classroom.id, name: classroom.name },
    assignments: assignments.map((a) => ({ id: a.id, title: a.title, deadline: a.deadline, maximum_score: Number(a.maximum_score) })),
    rows, stats, maxTotal,
  };
});

const colName = (n) => { let s = ""; for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/** Xuất bảng điểm ra file Excel: ô điểm là số, Tổng / % / Trung bình là công thức */
const exportGradebook = serviceAction(async (classId, actor) => {
  const data = await getGradebook(classId, actor);
  const wb = new ExcelJS.Workbook();
  wb.creator = "SGroup Classroom";
  const ws = wb.addWorksheet("Bảng điểm", { views: [{ state: "frozen", xSplit: 3, ySplit: 4 }] });
  const font = { name: "Arial", size: 10 };
  const n = data.assignments.length;
  const firstScore = 4;                 // cột D (1-based)
  const totalCol = firstScore + n;      // Tổng
  const pctCol = totalCol + 1;          // %
  const lastCol = pctCol;

  ws.getCell(1, 1).value = `Bảng điểm lớp: ${data.classroom.name}`;
  ws.getCell(1, 1).font = { ...font, size: 14, bold: true };
  ws.getCell(2, 1).value = `Xuất lúc ${new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} · Ô trống chữ = chưa có điểm (Chưa nộp / Chờ chấm / Cần sửa…)`;
  ws.getCell(2, 1).font = { ...font, italic: true, color: { argb: "FF666666" } };

  const header = ["STT", "Họ tên", "Email", ...data.assignments.map((a) => a.title), "Tổng điểm", "% điểm"];
  const maxRow = ["", "Điểm tối đa", "", ...data.assignments.map((a) => a.maximum_score), null, ""];
  ws.getRow(3).values = header;
  ws.getRow(4).values = maxRow;
  const L = (c) => colName(c - 1);
  ws.getCell(4, totalCol).value = n ? { formula: `SUM(${L(firstScore)}4:${L(firstScore + n - 1)}4)` } : 0;
  for (const r of [3, 4]) {
    ws.getRow(r).eachCell({ includeEmpty: true }, (cell, c) => {
      if (c > lastCol) return;
      cell.font = { ...font, bold: true, color: r === 3 ? { argb: "FFFFFFFF" } : undefined };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: r === 3 ? "FF5B3DF5" : "FFEDE9FE" } };
      cell.alignment = { vertical: "middle", horizontal: c <= 3 ? "left" : "center", wrapText: true };
    });
  }
  ws.getRow(3).height = 32;

  const firstData = 5;
  data.rows.forEach((row, i) => {
    const r = firstData + i;
    ws.getRow(r).values = [i + 1, row.member.name, row.member.email,
      ...row.cells.map((c) => (c.score !== null ? c.score : STATUS_TEXT[c.status] ?? c.status))];
    ws.getCell(r, totalCol).value = n ? { formula: `SUM(${L(firstScore)}${r}:${L(firstScore + n - 1)}${r})` } : 0;
    ws.getCell(r, pctCol).value = { formula: `IF($${L(totalCol)}$4>0,${L(totalCol)}${r}/$${L(totalCol)}$4,0)` };
    ws.getCell(r, pctCol).numFmt = "0.0%";
    ws.getRow(r).eachCell({ includeEmpty: true }, (cell, c) => {
      if (c > lastCol) return;
      cell.font = { ...font, color: typeof cell.value === "string" && c >= firstScore && c < totalCol ? { argb: "FF999999" } : undefined };
      if (c >= firstScore) cell.alignment = { horizontal: "center" };
    });
  });

  const lastData = firstData + data.rows.length - 1;
  const avgRow = lastData + 2;
  ws.getCell(avgRow, 2).value = "Điểm trung bình";
  ws.getCell(avgRow, 2).font = { ...font, bold: true };
  if (data.rows.length) {
    for (let c = firstScore; c <= totalCol; c += 1) {
      ws.getCell(avgRow, c).value = { formula: `IFERROR(AVERAGE(${L(c)}${firstData}:${L(c)}${lastData}),"")` };
      ws.getCell(avgRow, c).numFmt = "0.00";
      ws.getCell(avgRow, c).font = { ...font, bold: true };
      ws.getCell(avgRow, c).alignment = { horizontal: "center" };
    }
  }

  ws.getColumn(1).width = 6;
  ws.getColumn(2).width = 26;
  ws.getColumn(3).width = 30;
  for (let c = firstScore; c <= lastCol; c += 1) ws.getColumn(c).width = 16;

  const buffer = await wb.xlsx.writeBuffer();
  const safe = data.classroom.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "") || "lop";
  return { buffer: Buffer.from(buffer), filename: `BangDiem_${safe}.xlsx` };
});

export { getGradebook, exportGradebook };
