import jsPDF from "jspdf";

export type Kind = "student" | "teacher" | "school";
type Award = { label: string; title: string; subtitle: string; intro: string; body: (s: string, d: string) => string };

const EX = (s: string, d: string) => `the TASSA Advanced Level Geography ${s} Examination conducted on ${d}`;

export const AWARDS: Record<Kind, Award[]> = {
  student: [
    { label: "Appreciation", title: "CERTIFICATE", subtitle: "OF APPRECIATION", intro: "This certificate is proudly presented to",
      body: (s, d) => `in recognition of outstanding academic performance in ${EX(s, d)}. Your dedication and hard work are highly commended.` },
    { label: "Best candidate (merit)", title: "CERTIFICATE", subtitle: "OF ACADEMIC MERIT", intro: "This certificate is proudly awarded to",
      body: (s, d) => `in recognition of distinguished achievement as one of the best performing candidates in ${EX(s, d)}.` },
    { label: "Distinction (Grade A)", title: "CERTIFICATE", subtitle: "OF DISTINCTION", intro: "This certificate is proudly awarded to",
      body: (s, d) => `for attaining a Grade A with distinction in ${EX(s, d)}.` },
    { label: "Subject excellence", title: "CERTIFICATE", subtitle: "OF SUBJECT EXCELLENCE", intro: "This certificate is proudly awarded to",
      body: (s, d) => `for the highest mark in a Geography paper in ${EX(s, d)}.` },
    { label: "Most improved", title: "CERTIFICATE", subtitle: "OF COMMENDABLE IMPROVEMENT", intro: "This certificate is proudly presented to",
      body: (s, d) => `in recognition of remarkable improvement in performance in ${EX(s, d)}.` },
    { label: "Participation", title: "CERTIFICATE", subtitle: "OF PARTICIPATION", intro: "This is to certify that",
      body: (s, d) => `was a registered candidate and sat ${EX(s, d)}.` },
  ],
  teacher: [
    { label: "Best teacher", title: "CERTIFICATE", subtitle: "OF TEACHING EXCELLENCE", intro: "This certificate is proudly awarded to",
      body: (s, d) => `in recognition of distinguished teaching, dedicated mentorship and outstanding candidate performance in ${EX(s, d)}.` },
    { label: "Examination service", title: "CERTIFICATE", subtitle: "OF SERVICE & SUPERVISION", intro: "This certificate is presented to",
      body: (s, d) => `in grateful appreciation of integrity and service in the supervision and coordination of ${EX(s, d)}.` },
    { label: "Appreciation", title: "CERTIFICATE", subtitle: "OF APPRECIATION", intro: "This certificate is proudly presented to",
      body: (s, d) => `in appreciation of valuable contribution and commitment to ${EX(s, d)}.` },
  ],
  school: [
    { label: "Appreciation & merit", title: "CERTIFICATE", subtitle: "OF APPRECIATION & MERIT", intro: "This certificate is proudly awarded to",
      body: (s, d) => `in recognition of excellent institutional performance and commitment to academic excellence in ${EX(s, d)}.` },
    { label: "Best performing school", title: "CERTIFICATE", subtitle: "OF INSTITUTIONAL EXCELLENCE", intro: "This certificate is proudly awarded to",
      body: (s, d) => `for distinguished performance as one of the best performing schools in ${EX(s, d)}.` },
    { label: "Participation", title: "CERTIFICATE", subtitle: "OF PARTICIPATION", intro: "This is to certify that",
      body: (s, d) => `participated as a member school in ${EX(s, d)}.` },
  ],
};

export const SERIES = Array.from({ length: 8 }, (_, i) => `Series ${i + 1}`);

export function buildPdf(kind: Kind, award: number, extra: string, name: string, series: string, date: string, examDate: string, logo: string | null) {
  const t = AWARDS[kind][award] ?? AWARDS[kind][0];
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const W = 297, H = 210;
  const green: [number, number, number] = [6, 78, 59];
  const gold: [number, number, number] = [180, 140, 50];

  doc.setFillColor(253, 251, 243);
  doc.rect(0, 0, W, H, "F");
  doc.setDrawColor(...green); doc.setLineWidth(3); doc.rect(8, 8, W - 16, H - 16);
  doc.setDrawColor(...gold); doc.setLineWidth(0.8); doc.rect(13, 13, W - 26, H - 26);

  if (logo) {
    try { doc.addImage(logo, 22, 20, 28, 28); doc.addImage(logo, W - 50, 20, 28, 28); } catch { /* ignore bad image */ }
  }

  doc.setTextColor(...green);
  doc.setFont("times", "bold"); doc.setFontSize(15);
  doc.text("TANZANIA ADVANCED SOCRATIC SCHOOLS ASSOCIATION", W / 2, 30, { align: "center" });

  doc.setFont("times", "bold"); doc.setFontSize(40);
  doc.text(t.title, W / 2, 66, { align: "center" });
  doc.setTextColor(...gold); doc.setFontSize(18);
  doc.text(t.subtitle, W / 2, 77, { align: "center" });

  doc.setTextColor(60, 60, 60); doc.setFont("times", "italic"); doc.setFontSize(13);
  doc.text(t.intro, W / 2, 94, { align: "center" });

  doc.setTextColor(...green); doc.setFont("times", "bold"); doc.setFontSize(30);
  doc.text(name.toUpperCase() || "RECIPIENT NAME", W / 2, 112, { align: "center" });
  doc.setDrawColor(...gold); doc.setLineWidth(0.5); doc.line(W / 2 - 80, 116, W / 2 + 80, 116);

  let y = 128;
  if (extra.trim()) {
    doc.setTextColor(...gold); doc.setFont("times", "bold"); doc.setFontSize(13);
    doc.text(extra.trim(), W / 2, 124, { align: "center" }); y = 134;
  }
  doc.setTextColor(50, 50, 50); doc.setFont("times", "normal"); doc.setFontSize(13);
  doc.text(doc.splitTextToSize(t.body(series, examDate.trim() || "[examination date]"), 200), W / 2, y, { align: "center" });

  const d = new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  doc.setDrawColor(60, 60, 60); doc.setLineWidth(0.4);
  doc.line(35, 172, 105, 172); doc.line(W - 105, 172, W - 35, 172);
  doc.setFontSize(12); doc.setFont("times", "bold");
  doc.text(d, 70, 168, { align: "center" });
  doc.text("DAUDI MUSULA MANUMBA", W - 70, 178, { align: "center" });
  doc.setFont("times", "normal"); doc.setFontSize(10);
  doc.text("Date of Issue", 70, 178, { align: "center" });
  doc.text("TASSA Coordinator", W - 70, 184, { align: "center" });
  return doc;
}

