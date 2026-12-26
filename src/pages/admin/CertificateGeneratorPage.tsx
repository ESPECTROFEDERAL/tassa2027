import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { buildPdf, type Kind, AWARDS, SERIES } from "@/lib/certificate-pdf";
import CertificateIssuance from "@/components/CertificateIssuance";
import { ArrowLeft, Download, GraduationCap, School, Upload, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function CertificateGeneratorPage() {
  const navigate = useNavigate();
  const [kind, setKind] = useState<Kind>("student");
  const [award, setAward] = useState(0);
  const [extra, setExtra] = useState("");
  const [name, setName] = useState("");
  const [series, setSeries] = useState("Series 6");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [examDate, setExamDate] = useState("");
  const [logo, setLogo] = useState<string | null>(null);
  const [preview, setPreview] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      const url = buildPdf(kind, award, extra, name, series, date, examDate, logo).output("bloburl").toString();
      setPreview((old) => { if (old) URL.revokeObjectURL(old); return url; });
    }, 300);
    return () => clearTimeout(id);
  }, [kind, award, extra, name, series, date, examDate, logo]);

  const onLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !f.type.startsWith("image/")) return;
    const r = new FileReader();
    r.onload = () => setLogo(r.result as string);
    r.readAsDataURL(f);
  };

  const download = () =>
    buildPdf(kind, award, extra, name, series, date, examDate, logo).save(`Certificate-${(name || "recipient").replace(/\s+/g, "_")}.pdf`);

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto max-w-6xl px-4 py-8">
        <Button variant="ghost" onClick={() => navigate("/admin")} className="mb-4">
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to admin
        </Button>
        <h1 className="font-serif text-3xl font-bold text-foreground">Certificates</h1>
        <p className="mb-6 text-muted-foreground">Choose who it is for, type the name, and download.</p>

        <CertificateIssuance />
        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <div className="space-y-5 rounded-lg border bg-card p-5">
            <div className="grid grid-cols-3 gap-2">
              {([["student", "Student", GraduationCap], ["teacher", "Teacher", UserRound], ["school", "School", School]] as const).map(([k, label, Icon]) => (
                <Button key={k} size="sm" variant={kind === k ? "default" : "outline"} onClick={() => { setKind(k); setAward(0); setExtra(""); }}>
                  <Icon className="mr-1 h-4 w-4" /> {label}
                </Button>
              ))}
            </div>
            <div className="space-y-2">
              <Label>Certificate type</Label>
              <Select value={String(award)} onValueChange={(v) => setAward(Number(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{AWARDS[kind].map((a, i) => <SelectItem key={a.label} value={String(i)}>{a.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="name">{kind === "student" ? "Student name" : kind === "teacher" ? "Teacher name" : "School name"}</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)}
                placeholder={kind === "student" ? "e.g. Neema John" : kind === "teacher" ? "e.g. Mr. Juma Hassan" : "e.g. Geita Secondary School"} />
            </div>
            {kind !== "school" && (
              <div className="space-y-2">
                <Label htmlFor="extra">{kind === "teacher" ? "School (optional)" : "Position or school (optional)"}</Label>
                <Input id="extra" value={extra} onChange={(e) => setExtra(e.target.value)}
                  placeholder={kind === "teacher" ? "e.g. Nyakato Secondary School" : "e.g. 1st Position Overall"} />
              </div>
            )}
            <div className="space-y-2">
              <Label>Examination series</Label>
              <Select value={series} onValueChange={setSeries}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{SERIES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="exam-date">Examination conducted date</Label>
              <Input id="exam-date" value={examDate} onChange={(e) => setExamDate(e.target.value)}
                placeholder="e.g. 12–14 October 2026" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="date">Date of issue</Label>
              <Input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Logo</Label>
              <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={onLogo} />
              {logo ? (
                <div className="flex items-center gap-3">
                  <img src={logo} alt="Logo" className="h-12 w-12 rounded border object-contain" />
                  <Button variant="ghost" size="sm" onClick={() => setLogo(null)}><X className="mr-1 h-4 w-4" />Remove</Button>
                </div>
              ) : (
                <Button variant="outline" className="w-full" onClick={() => fileRef.current?.click()}>
                  <Upload className="mr-2 h-4 w-4" /> Add logo (PNG or JPG)
                </Button>
              )}
            </div>
            <Button className="w-full" size="lg" onClick={download} disabled={!name.trim() || !examDate.trim() || !date}>
              <Download className="mr-2 h-4 w-4" /> Download PDF
            </Button>
          </div>

          <div className="overflow-hidden rounded-lg border bg-muted">
            {preview && <iframe title="Certificate preview" src={`${preview}#toolbar=0&view=FitH`} className="h-[560px] w-full" />}
          </div>
        </div>
      </div>
    </div>
  );
}
