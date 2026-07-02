import { useState, useEffect, useRef, Fragment } from "react";
import { io } from "socket.io-client";
import http from "./http.js";

// Single shared socket instance — connects to the page's own origin, which the
// Vite dev-server proxy (see vite.config.js) forwards to the backend, exactly
// like http.js's relative-path fetches.
const socket = io(undefined, { path: "/socket.io", autoConnect: true });

/* ── Light theme: white background + indigo accents ── */
const C = {
  bg:       "#f5f5ff",
  sidebar:  "#1e1b4b",
  sidebarB: "#17144a",
  card:     "#ffffff",
  cardDeep: "#f3f4f6",
  border:   "#e5e7eb",
  indigo:   "#6366f1",
  indigoDk: "#4f46e5",
  purple:   "#8b5cf6",
  teal:     "#0d9488",
  green:    "#16a34a",
  orange:   "#ea580c",
  red:      "#dc2626",
  blue:     "#2563eb",
  yellow:   "#d97706",
  text:     "#111827",
  sub:      "#4b5563",
  muted:    "#9ca3af",
  white:    "#ffffff",
};

const G = {
  indigo:     "linear-gradient(135deg,#6366f1,#8b5cf6)",
  indigoSoft: "linear-gradient(135deg,#818cf8,#a78bfa)",
  teal:       "linear-gradient(135deg,#0d9488,#16a34a)",
  blue:       "linear-gradient(135deg,#2563eb,#6366f1)",
  orange:     "linear-gradient(135deg,#ea580c,#dc2626)",
  heroBg:     "linear-gradient(135deg,#1e1b4b 0%,#312e81 45%,#4338ca 100%)",
};

const shadow = "0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)";
const shadowMd = "0 4px 16px rgba(99,102,241,0.10), 0 2px 6px rgba(0,0,0,0.06)";

/* ── tiny helpers ── */
function GTop({ g }) {
  return <div style={{ position:"absolute",top:0,left:0,right:0,height:3,background:g,borderRadius:"12px 12px 0 0" }} />;
}
function Card({ g=G.indigo, style={}, children }) {
  return (
    <div style={{ background:C.card,border:`1px solid ${C.border}`,borderRadius:12,position:"relative",overflow:"hidden",boxShadow:shadow,...style }}>
      <GTop g={g} />
      {children}
    </div>
  );
}
function SCard({ title, sub, g=G.indigo, children }) {
  return (
    <Card g={g} style={{ padding:"22px 24px",marginBottom:20 }}>
      {title && <div style={{ fontSize:15,fontWeight:700,color:C.text,marginBottom:sub?4:14 }}>{title}</div>}
      {sub   && <div style={{ fontSize:12,color:C.muted,marginBottom:16 }}>{sub}</div>}
      {children}
    </Card>
  );
}
function Badge({ label, color }) {
  return <span style={{ display:"inline-block",padding:"3px 10px",borderRadius:20,fontSize:11,fontWeight:600,color,background:`${color}18`,border:`1px solid ${color}40` }}>{label}</span>;
}
const TH = { color:C.muted,fontWeight:500,fontSize:11,textTransform:"uppercase",letterSpacing:"0.06em",padding:"8px 14px",textAlign:"left",borderBottom:`1px solid ${C.border}` };
const TD = { padding:"12px 14px",borderBottom:`1px solid ${C.border}`,color:C.sub,fontSize:13 };

/* ═══════════════════════════════
   PUBLIC PAGES
   ═══════════════════════════════ */
function Hero() {
  return (
    <div style={{ background:G.heroBg,borderRadius:16,padding:"52px 48px",marginBottom:24,position:"relative",overflow:"hidden" }}>
      <div style={{ position:"absolute",top:-80,right:-80,width:320,height:320,borderRadius:"50%",background:"rgba(255,255,255,0.05)",pointerEvents:"none" }} />
      <div style={{ position:"absolute",bottom:-60,left:-60,width:260,height:260,borderRadius:"50%",background:"rgba(255,255,255,0.03)",pointerEvents:"none" }} />
      <div style={{ fontSize:11,color:"rgba(255,255,255,0.6)",fontWeight:700,letterSpacing:"0.13em",textTransform:"uppercase",marginBottom:14 }}>Singapore's Leading Emergency Medical Services Provider</div>
      <div style={{ fontSize:38,fontWeight:800,color:"#ffffff",lineHeight:1.15,marginBottom:14 }}>
        Your Trusted Partner in<br /><span style={{ color:"#a5b4fc" }}>Emergency Response</span> &amp; First Aid.
      </div>
      <div style={{ fontSize:14,color:"rgba(255,255,255,0.65)",maxWidth:580,lineHeight:1.8,marginBottom:28 }}>
        Emergencies First Aid &amp; Rescue (EFAR) is a private ambulance and first aid training company
        registered with the Ministry of Health Singapore. We provide 24/7 emergency and non-emergency
        ambulance services, event medical coverage, and WSQ-accredited first aid training island-wide.
      </div>
      <div style={{ display:"flex",gap:12,flexWrap:"wrap",marginBottom:28 }}>
        <a href="https://wa.me/15556435278" target="_blank" rel="noreferrer"
          style={{ display:"inline-flex",alignItems:"center",gap:8,padding:"11px 24px",borderRadius:10,background:"rgba(255,255,255,0.15)",backdropFilter:"blur(8px)",border:"1px solid rgba(255,255,255,0.2)",color:"#fff",fontWeight:700,fontSize:14,textDecoration:"none" }}>
          🚑 Call Us: +65 6297 8000
        </a>
        <span style={{ display:"inline-flex",alignItems:"center",gap:8,padding:"11px 24px",borderRadius:10,color:"#99f6e4",fontWeight:600,fontSize:14,border:"1px solid rgba(153,246,228,0.3)" }}>
          📧 admin@emergencies.com.sg
        </span>
      </div>
      <div style={{ display:"flex",gap:10,flexWrap:"wrap" }}>
        {[["MOH Licensed","#a5b4fc"],["WSQ Accredited","#c4b5fd"],["24/7 Operations","#99f6e4"],["Island-Wide Coverage","#fde68a"],["BCLS & AED Certified","#93c5fd"]].map(([l,col])=>(
          <span key={l} style={{ padding:"6px 14px",borderRadius:20,fontSize:12,fontWeight:600,color:col,background:"rgba(255,255,255,0.08)",border:`1px solid ${col}40` }}>{l}</span>
        ))}
      </div>
    </div>
  );
}
function StatsBar() {
  return (
    <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:14,marginBottom:20 }}>
      {[["24/7","Emergency ambulance availability"],["2010","Year established"],["1000+","Events covered annually"],["WSQ","Accredited training provider"]].map(([n,l])=>(
        <Card key={l} g={G.indigo} style={{ padding:"18px 20px" }}>
          <div style={{ fontSize:26,fontWeight:800,color:C.indigo,marginBottom:4 }}>{n}</div>
          <div style={{ fontSize:12,color:C.muted,lineHeight:1.5 }}>{l}</div>
        </Card>
      ))}
    </div>
  );
}
function ServicesGrid() {
  const list = [
    { icon:"🚑",title:"Private Ambulance Services",desc:"MOH-licensed 24/7 emergency and non-emergency ambulance services with AED-equipped fleet.",col:C.indigo },
    { icon:"🏥",title:"Event Medical Services",desc:"On-site medical standby for marathons, concerts, corporate events and mass gatherings.",col:C.purple },
    { icon:"🎓",title:"First Aid Training",desc:"WSQ-accredited BCLS+AED, Standard First Aid, and occupational first aid courses.",col:C.teal },
    { icon:"🩺",title:"Medical Escort Services",desc:"Safe transport with trained medical personnel between hospitals, clinics, or home care.",col:C.blue },
    { icon:"🏢",title:"Corporate Medical Retainer",desc:"Dedicated first aid officers and AED management for workplaces and industrial sites.",col:C.orange },
    { icon:"📋",title:"CPR & AED Courses",desc:"Practical CPR and AED certification recognised under Singapore's Heart Safe Community.",col:C.red },
  ];
  return (
    <SCard title="Our Services" sub="Comprehensive emergency medical services and first aid training across Singapore" g={G.indigoSoft}>
      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12 }}>
        {list.map(s=>(
          <div key={s.title} style={{ background:C.cardDeep,borderRadius:10,padding:"16px",border:`1px solid ${C.border}`,borderLeft:`3px solid ${s.col}` }}>
            <div style={{ fontSize:24,marginBottom:8 }}>{s.icon}</div>
            <div style={{ fontSize:12.5,fontWeight:700,color:C.text,marginBottom:4 }}>{s.title}</div>
            <div style={{ fontSize:11.5,color:C.muted,lineHeight:1.55 }}>{s.desc}</div>
          </div>
        ))}
      </div>
    </SCard>
  );
}
function WhyUs() {
  return (
    <SCard title="Why Choose EFAR?" sub="Trusted by hospitals, corporations, event organisers, and individuals across Singapore" g={G.blue}>
      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}>
        {[
          { icon:"✅",title:"MOH-Licensed Ambulance Operator",desc:"Fully licensed by MOH Singapore to operate private ambulances and provide pre-hospital emergency care." },
          { icon:"🎓",title:"WSQ-Accredited Training Provider",desc:"First aid and CPR courses accredited under Singapore's Workforce Skills Qualifications framework." },
          { icon:"⏱️",title:"Fast Response Times",desc:"Strategically located fleet for swift island-wide deployment, 24/7, 365 days a year." },
          { icon:"👩‍⚕️",title:"Trained Medical Professionals",desc:"Qualified EMTs, paramedics, nurses, and first aid instructors with extensive field experience." },
          { icon:"🏆",title:"Experienced Event Partner",desc:"Over a decade providing medical coverage for major sporting events, concerts, and functions." },
          { icon:"📞",title:"24/7 Hotline Support",desc:"Reach us any time via WhatsApp. Our team is always ready to assist with bookings and dispatch." },
        ].map(w=>(
          <div key={w.title} style={{ display:"flex",gap:12,background:C.cardDeep,borderRadius:10,padding:"14px",border:`1px solid ${C.border}` }}>
            <div style={{ fontSize:20,flexShrink:0,marginTop:2 }}>{w.icon}</div>
            <div>
              <div style={{ fontSize:12.5,fontWeight:700,color:C.text,marginBottom:3 }}>{w.title}</div>
              <div style={{ fontSize:11.5,color:C.muted,lineHeight:1.55 }}>{w.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </SCard>
  );
}
function CtaStrip() {
  return (
    <div style={{ background:G.heroBg,borderRadius:14,padding:"26px 36px",marginBottom:20,position:"relative",overflow:"hidden",display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:16 }}>
      <div>
        <div style={{ fontSize:17,fontWeight:800,color:"#ffffff",marginBottom:4 }}>Need an ambulance or medical standby?</div>
        <div style={{ fontSize:12.5,color:"rgba(255,255,255,0.55)" }}>Available 24 hours, 7 days a week — including public holidays.</div>
      </div>
      <div style={{ display:"flex",gap:12,flexWrap:"wrap" }}>
        <a href="https://wa.me/15556435278" target="_blank" rel="noreferrer"
          style={{ display:"inline-flex",alignItems:"center",gap:8,padding:"10px 22px",borderRadius:10,background:"rgba(255,255,255,0.15)",border:"1px solid rgba(255,255,255,0.25)",color:"#fff",fontWeight:700,fontSize:13,textDecoration:"none" }}>
          📞 +65 6297 8000
        </a>
        <a href="mailto:admin@emergencies.com.sg"
          style={{ display:"inline-flex",alignItems:"center",gap:8,padding:"10px 22px",borderRadius:10,color:"#99f6e4",fontWeight:600,fontSize:13,border:"1px solid rgba(153,246,228,0.3)",textDecoration:"none" }}>
          ✉️ Email Us
        </a>
      </div>
    </div>
  );
}
function AboutPage() {
  return (
    <>
      <div style={{ background:G.heroBg,borderRadius:16,padding:"44px 48px",marginBottom:20,position:"relative",overflow:"hidden" }}>
        <div style={{ position:"absolute",top:-80,right:-80,width:280,height:280,borderRadius:"50%",background:"rgba(255,255,255,0.05)",pointerEvents:"none" }} />
        <div style={{ fontSize:11,color:"rgba(255,255,255,0.55)",fontWeight:700,letterSpacing:"0.13em",textTransform:"uppercase",marginBottom:12 }}>Who We Are</div>
        <div style={{ fontSize:32,fontWeight:800,color:"#ffffff",lineHeight:1.2,marginBottom:12 }}>Built on <span style={{ color:"#a5b4fc" }}>Trust.</span><br />Driven by Purpose.</div>
        <div style={{ fontSize:13.5,color:"rgba(255,255,255,0.65)",maxWidth:520,lineHeight:1.8,marginBottom:22 }}>
          Founded in Singapore, Emergencies First Aid &amp; Rescue is a healthcare and training service provider
          committed to saving lives through rapid response, expert training, and operational excellence.
        </div>
        <div style={{ display:"flex",gap:10,flexWrap:"wrap" }}>
          {[["Est. 2010","#a5b4fc"],["MOH Licensed","#99f6e4"],["50+ Staff","#c4b5fd"],["24/7 Operations","#fde68a"]].map(([l,col])=>(
            <span key={l} style={{ padding:"6px 14px",borderRadius:20,fontSize:12,fontWeight:600,color:col,background:"rgba(255,255,255,0.08)",border:`1px solid ${col}40` }}>{l}</span>
          ))}
        </div>
      </div>
      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:20 }}>
        <SCard title="🎯 Our Mission" g={G.indigo}>
          <p style={{ fontSize:13,color:C.sub,lineHeight:1.8,margin:0 }}>
            To provide rapid, reliable, and compassionate emergency medical services to the people of Singapore —
            ensuring every individual receives timely care when it matters most.
          </p>
        </SCard>
        <SCard title="🔭 Our Vision" g={G.indigoSoft}>
          <p style={{ fontSize:13,color:C.sub,lineHeight:1.8,margin:0 }}>
            To become Singapore's most trusted emergency services provider — innovating through technology and
            setting the gold standard for pre-hospital care and first aid training excellence.
          </p>
        </SCard>
      </div>
      <SCard title="🤝 Our Core Values" g={G.indigo}>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:12 }}>
          {[
            { icon:"⚡",title:"Speed",desc:"Every second counts. We optimise for the fastest possible response.",col:C.teal },
            { icon:"🎓",title:"Excellence",desc:"MOH-accredited training and certified paramedics at every level.",col:C.indigo },
            { icon:"❤️",title:"Compassion",desc:"We treat every patient with dignity, care, and empathy.",col:C.red },
            { icon:"🔒",title:"Reliability",desc:"Operational 24/7, 365 days — rain or shine, no exceptions.",col:C.orange },
            { icon:"🔗",title:"Collaboration",desc:"Working alongside hospitals, SCDF, and community partners.",col:C.purple },
            { icon:"💡",title:"Innovation",desc:"Embracing technology to build leaner, smarter operations.",col:C.blue },
          ].map(v=>(
            <div key={v.title} style={{ background:C.cardDeep,borderRadius:10,padding:"14px",border:`1px solid ${C.border}` }}>
              <div style={{ fontSize:20,marginBottom:8 }}>{v.icon}</div>
              <div style={{ fontSize:12.5,fontWeight:600,color:v.col,marginBottom:3 }}>{v.title}</div>
              <div style={{ fontSize:11.5,color:C.muted,lineHeight:1.5 }}>{v.desc}</div>
            </div>
          ))}
        </div>
      </SCard>
    </>
  );
}

function ContactPage() {
  return (
    <>
      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:14,marginBottom:20 }}>
        {[
          { icon:"📞",label:"Emergency Hotline",value:"+65 6297 8000",sub:"Available 24/7",col:C.indigo,g:G.indigo },
          { icon:"📧",label:"General Enquiries",value:"admin@emergencies.com.sg",sub:"Reply within 1 business day",col:C.purple,g:G.indigoSoft },
          { icon:"📍",label:"Our Office",value:"Singapore",sub:"Serving island-wide",col:C.teal,g:G.teal },
        ].map(c=>(
          <Card key={c.label} g={c.g} style={{ padding:"20px" }}>
            <div style={{ width:40,height:40,borderRadius:"50%",background:`${c.col}12`,border:`1px solid ${c.col}30`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,marginBottom:12 }}>{c.icon}</div>
            <div style={{ fontSize:10.5,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:3 }}>{c.label}</div>
            <div style={{ fontSize:13.5,fontWeight:600,color:C.text,marginBottom:2 }}>{c.value}</div>
            <div style={{ fontSize:11.5,color:C.muted }}>{c.sub}</div>
          </Card>
        ))}
      </div>
      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:16 }}>
        <div style={{ borderRadius:14,background:"linear-gradient(135deg,#6366f1,#7c3aed)",padding:"36px 28px",display:"flex",flexDirection:"column",justifyContent:"center",alignItems:"center",textAlign:"center",gap:14 }}>
          <div style={{ width:56,height:56,borderRadius:"50%",background:"rgba(255,255,255,0.18)",display:"flex",alignItems:"center",justifyContent:"center" }}>
            <svg width="22" height="22" viewBox="0 0 14 14" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
          </div>
          <div style={{ fontSize:20,fontWeight:800,color:"#fff",lineHeight:1.3 }}>Talk to Our Team</div>
          <div style={{ fontSize:13,color:"rgba(255,255,255,0.88)",lineHeight:1.75,maxWidth:260 }}>
            Have a question? Call our hotline for immediate assistance, or reach us by email — a real team member will get back to you personally.
          </div>
          <div style={{ display:"flex",flexWrap:"wrap",gap:8,justifyContent:"center",marginTop:4 }}>
            {["24/7 hotline","Same-day email reply","Real people, no bots"].map(t=>(
              <span key={t} style={{ background:"rgba(255,255,255,0.16)",padding:"5px 14px",borderRadius:20,fontSize:11.5,color:"#fff",fontWeight:500 }}>{t}</span>
            ))}
          </div>
          <a href="tel:+6562978000" style={{ fontSize:13,fontWeight:700,color:"#fff",marginTop:4,textDecoration:"underline" }}>
            📞 +65 6297 8000
          </a>
        </div>
        <div style={{ display:"flex",flexDirection:"column",gap:14 }}>
          <SCard title="🕐 Operating Hours" g={G.indigoSoft}>
            {[["Emergency Dispatch","24 / 7 / 365",C.indigo],["Monday – Friday","8:00am – 6:00pm",C.teal],["Saturday","8:00am – 1:00pm",C.purple],["Sunday & PH","Emergency only",C.muted]].map(([d,h,col])=>(
              <div key={d} style={{ display:"flex",justifyContent:"space-between",padding:"9px 0",borderBottom:`1px solid ${C.border}` }}>
                <span style={{ fontSize:13,color:C.sub }}>{d}</span>
                <span style={{ fontSize:13,fontWeight:600,color:col }}>{h}</span>
              </div>
            ))}
          </SCard>
          <SCard title="📲 Follow Us" g={G.indigo}>
            {[["🌐","Website","emergencies.com.sg",C.teal],["📘","Facebook","fb.com/emergenciessg",C.blue],["📸","Instagram","@emergencies.sg",C.indigo],["💼","LinkedIn","linkedin.com/company/ef-rescue",C.purple]].map(([icon,label,val,col])=>(
              <div key={label} style={{ display:"flex",alignItems:"center",gap:12,padding:"8px 0",borderBottom:`1px solid ${C.border}` }}>
                <span style={{ fontSize:18,width:22 }}>{icon}</span>
                <div>
                  <div style={{ fontSize:10.5,color:C.muted,marginBottom:1 }}>{label}</div>
                  <div style={{ fontSize:12.5,color:col,fontWeight:500 }}>{val}</div>
                </div>
              </div>
            ))}
          </SCard>
        </div>
      </div>
    </>
  );
}

/* ═══════════════════════════════
   LOGIN PAGE
   ═══════════════════════════════ */
function LoginPage({ onLogin, onBack }) {
  const [email,setEmail]=useState("");
  const [pw,setPw]=useState("");
  const [err,setErr]=useState("");

  function handleLogin() {
    if(!email||!pw){ setErr("Please enter both email and password."); return; }
    onLogin();
  }

  const inputStyle = {
    width:"100%",background:"#ffffff",border:"1.5px solid #d1d5db",
    borderRadius:8,padding:"11px 14px",color:"#111827",fontSize:14,
    outline:"none",boxSizing:"border-box",fontFamily:"'Inter','Segoe UI',sans-serif",
  };

  return (
    <div style={{ display:"flex",height:"100vh",fontFamily:"'Inter','Segoe UI',sans-serif",overflow:"hidden" }}>
      {/* LEFT — dark indigo panel */}
      <div style={{ flex:"0 0 58%",background:G.heroBg,position:"relative",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",overflow:"hidden" }}>
        <div style={{ position:"absolute",top:"-12%",right:"-8%",width:"52%",paddingBottom:"52%",borderRadius:"50%",background:"rgba(255,255,255,0.06)",border:"1px solid rgba(255,255,255,0.08)" }} />
        <div style={{ position:"absolute",bottom:"-18%",left:"-12%",width:"62%",paddingBottom:"62%",borderRadius:"50%",background:"rgba(255,255,255,0.04)",border:"1px solid rgba(255,255,255,0.06)" }} />
        <div style={{ position:"relative",zIndex:1,textAlign:"center",padding:"0 60px" }}>
          <div style={{ fontSize:88,fontWeight:900,color:"rgba(255,255,255,0.13)",lineHeight:1,marginBottom:22,letterSpacing:"-4px" }}>+</div>
          <div style={{ fontSize:54,fontWeight:900,color:"#ffffff",letterSpacing:"-1px",marginBottom:14 }}>EFAR</div>
          <div style={{ fontSize:16,color:"rgba(255,255,255,0.55)",lineHeight:1.65,maxWidth:300,margin:"0 auto" }}>
            Intelligent Ambulance Workforce<br />Management System
          </div>
        </div>
      </div>

      {/* RIGHT — white form panel */}
      <div style={{ flex:1,background:"#ffffff",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"48px 40px",overflowY:"auto" }}>
        <div style={{ width:"100%",maxWidth:380 }}>
          <div style={{ display:"flex",alignItems:"center",gap:10,marginBottom:36 }}>
            <div style={{ width:36,height:36,borderRadius:"50%",background:"#6366f1",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center" }}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
            </div>
            <span style={{ fontSize:18,fontWeight:700,color:"#1f2937" }}>EFAR</span>
          </div>
          <h1 style={{ fontSize:28,fontWeight:700,color:"#111827",marginBottom:6 }}>Welcome back</h1>
          <p style={{ fontSize:14,color:"#6b7280",marginBottom:28 }}>Sign in to your account to continue</p>
          {err && <div style={{ background:"#fee2e2",border:"1px solid #fca5a5",borderRadius:8,padding:"10px 14px",fontSize:12,color:"#dc2626",marginBottom:14 }}>{err}</div>}
          <div style={{ marginBottom:16 }}>
            <label style={{ fontSize:13,fontWeight:500,color:"#374151",display:"block",marginBottom:6 }}>Email Address</label>
            <input type="email" placeholder="you@efar.com.my" value={email} onChange={e=>setEmail(e.target.value)} style={inputStyle} />
          </div>
          <div style={{ marginBottom:8 }}>
            <label style={{ fontSize:13,fontWeight:500,color:"#374151",display:"block",marginBottom:6 }}>Password</label>
            <input type="password" placeholder="••••••••" value={pw} onChange={e=>setPw(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleLogin()} style={inputStyle} />
          </div>
          <div style={{ textAlign:"right",marginBottom:26 }}>
            <span style={{ fontSize:13,color:"#6366f1",cursor:"pointer",fontWeight:500 }}>Forgot password?</span>
          </div>
          <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:14 }}>
            <div style={{ flex:1,height:1,background:"#e5e7eb" }} />
            <span style={{ fontSize:11,fontWeight:600,color:"#9ca3af",letterSpacing:"0.08em",whiteSpace:"nowrap" }}>QUICK DEMO ACCESS</span>
            <div style={{ flex:1,height:1,background:"#e5e7eb" }} />
          </div>
          <button onClick={()=>onLogin("paramedic")} style={{ width:"100%",padding:"13px",borderRadius:10,background:"#6366f1",color:"#fff",fontWeight:600,fontSize:14,border:"none",cursor:"pointer",marginBottom:12 }}>
            Sign In as Paramedic / Driver
          </button>
          <button onClick={()=>onLogin("director")} style={{ width:"100%",padding:"13px",borderRadius:10,background:"transparent",color:"#6366f1",fontWeight:600,fontSize:14,border:"2px solid #6366f1",cursor:"pointer" }}>
            Sign In as Operations Director
          </button>
          <button onClick={onBack} style={{ display:"block",marginTop:16,width:"100%",padding:"9px",borderRadius:8,background:"transparent",border:"1px solid #e5e7eb",color:"#9ca3af",fontSize:12,cursor:"pointer" }}>
            ← Back to site
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════
   DASHBOARD TABS
   ═══════════════════════════════ */
const TAB_ICONS = {
  dashboard: <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="1" width="6" height="6" rx="1"/><rect x="9" y="1" width="6" height="6" rx="1"/><rect x="1" y="9" width="6" height="6" rx="1"/><rect x="9" y="9" width="6" height="6" rx="1"/></svg>,
  scheduler: <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="3" width="14" height="12" rx="2"/><path d="M1 7h14"/><path d="M5 1v4M11 1v4"/></svg>,
  roster:    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M3 4h10M3 8h10M3 12h6"/></svg>,
  leave:     <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="1" width="10" height="14" rx="1.5"/><path d="M6 5h4M6 8h4M6 11h2"/></svg>,
  conflicts: <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2L14.5 13.5H1.5L8 2z"/><path d="M8 6.5v3"/><circle cx="8" cy="11.5" r="0.5" fill="currentColor"/></svg>,
  employees: <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="5" r="2.5"/><path d="M1 14c0-3 2-5 5-5s5 2 5 5"/><circle cx="12" cy="5" r="2"/><path d="M15 14c0-2.5-1.5-4-3-4.5"/></svg>,
  schedule:  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="3" width="14" height="12" rx="2"/><path d="M1 7h14"/><path d="M5 1v4M11 1v4"/></svg>,
  profile:   <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="8" cy="5" r="3"/><path d="M2 15c0-4 2.5-6 6-6s6 2 6 6"/></svg>,
  settings:  <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="8" cy="8" r="2.5"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3.05 3.05l1.41 1.41M11.54 11.54l1.41 1.41M12.95 3.05l-1.41 1.41M4.46 11.54l-1.41 1.41"/></svg>,
};

const TABS = [
  { id:"dashboard",  label:"Dashboard" },
  { id:"scheduler",  label:"Auto Scheduler" },
  { id:"leave",      label:"Leave & Emergency" },
  { id:"conflicts",  label:"Conflict Detection" },
  { id:"employees",  label:"Employee Database" },
];

function DashboardTab() {
  return (
    <div style={{ display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",minHeight:360,textAlign:"center" }}>
      <div style={{ fontSize:56,marginBottom:20,opacity:0.15 }}>⊞</div>
      <div style={{ fontSize:20,fontWeight:700,color:C.text,marginBottom:8 }}>Workforce Dashboard</div>
      <div style={{ fontSize:13.5,color:C.muted,maxWidth:380,lineHeight:1.7,marginBottom:24 }}>
        Real-time ambulance manpower visibility, KPI tracking, and roster coverage will be displayed here once data is connected.
      </div>
      <div style={{ padding:"8px 22px",borderRadius:20,background:`${C.teal}12`,border:`1px solid ${C.teal}40`,fontSize:12.5,fontWeight:600,color:C.teal }}>
        Coming Soon — Week 15
      </div>
    </div>
  );
}
function SchedulerTab() {
  return (
    <div style={{ display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",minHeight:360,textAlign:"center" }}>
      <div style={{ fontSize:56,marginBottom:20,opacity:0.15 }}>🗓</div>
      <div style={{ fontSize:20,fontWeight:700,color:C.text,marginBottom:8 }}>Auto Scheduler</div>
      <div style={{ fontSize:13.5,color:C.muted,maxWidth:380,lineHeight:1.7,marginBottom:24 }}>
        AI-powered scheduling will automatically assign manpower based on availability, demand patterns, and operational constraints.
      </div>
      <div style={{ padding:"8px 22px",borderRadius:20,background:`${C.indigo}12`,border:`1px solid ${C.indigo}40`,fontSize:12.5,fontWeight:600,color:C.indigo }}>
        Coming Soon — Week 15
      </div>
    </div>
  );
}

function LeaveTab() {
  const WA_NUMBER = "https://wa.me/15556435278";
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rejectId, setRejectId] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [search, setSearch] = useState("");

  const [staffList, setStaffList] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [emgForm, setEmgForm]     = useState({ date:"", start:"", end:"", ambulance:"", role:"" });
  const [emgNotice, setEmgNotice] = useState(null);
  const [expandedBroadcast, setExpandedBroadcast] = useState(null); // broadcast id or null

  function fetchRequests() {
    setLoading(true);
    http.get("/api/leave").then(data => { setRequests(data); setLoading(false); }).catch(()=>setLoading(false));
  }
  function fetchEmergencyData() {
    http.get("/api/staff").then(setStaffList).catch(()=>{});
    http.get("/api/emergency").then(setBroadcasts).catch(()=>{});
  }
  useEffect(() => { fetchRequests(); fetchEmergencyData(); }, []);
  useEffect(() => {
    socket.on("emergency:updated", fetchEmergencyData);
    return () => socket.off("emergency:updated", fetchEmergencyData);
  }, []);

  async function approve(id) {
    await http.post(`/api/leave/approve/${id}`);
    fetchRequests();
  }
  async function reject(id) {
    await http.post(`/api/leave/reject/${id}`, { reason: rejectReason || "No reason provided." });
    setRejectId(null); setRejectReason(""); fetchRequests();
  }

  async function broadcastEmergency(e) {
    e.preventDefault();
    const res = await http.post("/api/emergency/broadcast", emgForm);
    if (res?.error) { setEmgNotice({ type:"error", text:res.error }); return; }
    setEmgForm({ date:"", start:"", end:"", ambulance:"", role:"" });
    setEmgNotice({ type:"success", text:res.message });
    fetchEmergencyData();
  }

  const statusColor = { pending: C.yellow, approved: C.green, rejected: C.red };
  const emgStatusColor = { open:C.yellow, filled:C.green, expired:C.red };
  const staffName = (id) => staffList.find(s=>s.id===id)?.name || id;
  const emgInp = { background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:8,padding:"9px 12px",color:C.text,fontSize:13,outline:"none",boxSizing:"border-box" };

  return (
    <>
      <div style={{ background:G.heroBg,borderRadius:14,padding:"26px 32px",marginBottom:20,position:"relative",overflow:"hidden" }}>
        <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:14 }}>
          <div style={{ display:"flex",alignItems:"center",gap:14 }}>
            <div style={{ width:48,height:48,borderRadius:12,background:"rgba(255,255,255,0.12)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,flexShrink:0 }}>💬</div>
            <div>
              <div style={{ fontSize:16,fontWeight:700,color:"#ffffff",marginBottom:4 }}>Leave Management via WhatsApp Bot</div>
              <div style={{ fontSize:12.5,color:"rgba(255,255,255,0.55)",lineHeight:1.6 }}>
                Staff send <strong style={{ color:"#ffffff" }}>leave</strong> on WhatsApp to apply. Review and approve requests below.
              </div>
            </div>
          </div>
          <div style={{ display:"flex",gap:10,alignItems:"center" }}>
            <a href={WA_NUMBER} target="_blank" rel="noreferrer" style={{ display:"inline-flex",alignItems:"center",gap:8,padding:"10px 22px",borderRadius:10,background:"rgba(255,255,255,0.15)",border:"1px solid rgba(255,255,255,0.25)",color:"#fff",fontWeight:700,fontSize:13,textDecoration:"none" }}>
              💬 Open WhatsApp
            </a>
            <button onClick={fetchRequests} style={{ padding:"10px 16px",borderRadius:10,background:"rgba(255,255,255,0.08)",border:"1px solid rgba(255,255,255,0.2)",color:"rgba(255,255,255,0.7)",fontSize:13,cursor:"pointer" }}>↻ Refresh</button>
          </div>
        </div>
      </div>

      <SCard title="📋 Leave Requests" sub="All submitted leave applications" g={G.teal}>
        <div style={{ marginBottom:14 }}>
          <input type="text" placeholder="Search by Ref ID, name, role, ambulance, leave type, dates or status..." value={search} onChange={e=>setSearch(e.target.value)}
            style={{ width:"100%",background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:8,padding:"9px 14px",color:C.text,fontSize:13,outline:"none",boxSizing:"border-box" }} />
        </div>
        {loading ? (
          <div style={{ textAlign:"center",padding:"32px 0",color:C.muted,fontSize:13 }}>Loading...</div>
        ) : requests.filter(r=>[r.id,r.fullName,r.role,r.ambulance,r.leaveType,r.leaveDates,r.status].some(v=>(v||"").toLowerCase().includes(search.toLowerCase()))).length===0 ? (
          <div style={{ textAlign:"center",padding:"32px 0",color:C.muted,fontSize:13 }}>{search?"No matching requests found.":"No leave requests yet."}</div>
        ) : (
          <table style={{ width:"100%",borderCollapse:"collapse",fontSize:13 }}>
            <thead><tr>{["Ref ID","Name","Role","Ambulance","Leave Type","Date(s)","Document","Submitted","Status","Actions"].map(h=><th key={h} style={TH}>{h}</th>)}</tr></thead>
            <tbody>
              {requests.filter(r=>[r.id,r.fullName,r.role,r.ambulance,r.leaveType,r.leaveDates,r.status].some(v=>(v||"").toLowerCase().includes(search.toLowerCase()))).map(r=>(
                <tr key={r.id}>
                  <td style={{ ...TD,fontWeight:700,color:C.muted,fontSize:11 }}>{r.id}</td>
                  <td style={{ ...TD,fontWeight:600,color:C.text }}>{r.fullName}</td>
                  <td style={TD}>{r.role}</td>
                  <td style={TD}>{r.ambulance}</td>
                  <td style={TD}>{r.leaveType}</td>
                  <td style={TD}>{r.leaveDates}</td>
                  <td style={{ ...TD,fontSize:11,color:C.muted }}>{r.mcDocument}</td>
                  <td style={{ ...TD,fontSize:11,color:C.muted }}>{new Date(r.submittedAt).toLocaleString()}</td>
                  <td style={TD}><Badge label={r.status} color={statusColor[r.status]||C.muted} /></td>
                  <td style={TD}>
                    {r.status==="pending"?(
                      <div style={{ display:"flex",gap:"6px" }}>
                        <button onClick={()=>approve(r.id)} style={{ padding:"5px 12px",borderRadius:6,background:C.green+"18",border:`1px solid ${C.green}`,color:C.green,fontSize:11,fontWeight:600,cursor:"pointer" }}>Approve</button>
                        <button onClick={()=>setRejectId(r.id)} style={{ padding:"5px 12px",borderRadius:6,background:C.red+"18",border:`1px solid ${C.red}`,color:C.red,fontSize:11,fontWeight:600,cursor:"pointer" }}>Reject</button>
                      </div>
                    ):null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SCard>

      {rejectId && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100 }}>
          <div style={{ background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:14,padding:"28px 32px",width:420,boxShadow:shadowMd }}>
            <div style={{ fontSize:16,fontWeight:700,color:C.text,marginBottom:12 }}>Reject Leave Request</div>
            <div style={{ fontSize:12.5,color:C.muted,marginBottom:10 }}>Provide a reason (sent to staff via WhatsApp):</div>
            <textarea rows={3} value={rejectReason} onChange={e=>setRejectReason(e.target.value)} placeholder="e.g. Insufficient staffing on that date..." style={{ width:"100%",background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:8,padding:"10px 12px",color:C.text,fontSize:13,outline:"none",boxSizing:"border-box",resize:"vertical" }} />
            <div style={{ display:"flex",gap:10,marginTop:16,justifyContent:"flex-end" }}>
              <button onClick={()=>{ setRejectId(null); setRejectReason(""); }} style={{ padding:"9px 20px",borderRadius:8,background:"transparent",border:`1px solid ${C.border}`,color:C.sub,fontSize:13,cursor:"pointer" }}>Cancel</button>
              <button onClick={()=>reject(rejectId)} style={{ padding:"9px 20px",borderRadius:8,background:C.red+"18",border:`1px solid ${C.red}`,color:C.red,fontSize:13,fontWeight:600,cursor:"pointer" }}>Confirm Reject</button>
            </div>
          </div>
        </div>
      )}

      <SCard title="📌 How It Works" sub="Once you open WhatsApp, the bot takes over" g={G.blue}>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr 1fr",gap:12 }}>
          {[
            { step:"1",label:"Open Chat",    desc:"Click the button above to open WhatsApp.",col:C.teal },
            { step:"2",label:'Type "leave"', desc:"Send the word leave to start the bot flow.",col:C.blue },
            { step:"3",label:"Bot asks you", desc:"Bot asks for your name, role, dates, ambulance & leave type.",col:C.purple },
            { step:"4",label:"Upload MC",    desc:"For Medical Leave, upload your MC.",col:C.orange },
            { step:"5",label:"Done",         desc:"Bot confirms. Ops Director reviews on this dashboard.",col:C.green },
          ].map(s=>(
            <div key={s.step} style={{ background:C.cardDeep,borderRadius:10,padding:"14px",border:`1px solid ${C.border}`,textAlign:"center" }}>
              <div style={{ width:30,height:30,borderRadius:"50%",background:`${s.col}12`,border:`1px solid ${s.col}40`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,fontWeight:700,color:s.col,margin:"0 auto 10px" }}>{s.step}</div>
              <div style={{ fontSize:12,fontWeight:700,color:C.text,marginBottom:4 }}>{s.label}</div>
              <div style={{ fontSize:11,color:C.muted,lineHeight:1.5 }}>{s.desc}</div>
            </div>
          ))}
        </div>
      </SCard>

      <SCard title="🚨 Emergency Replacement" sub="Broadcast an urgent open shift — first eligible staff to reply ACCEPT gets assigned" g={G.orange}>
        {emgNotice && (
          <div style={{ background: emgNotice.type==="success" ? `${C.green}12` : `${C.red}12`,border:`1px solid ${emgNotice.type==="success"?C.green:C.red}`,borderRadius:8,padding:"10px 14px",fontSize:12.5,color:emgNotice.type==="success"?C.green:C.red,marginBottom:16 }}>
            {emgNotice.type==="success" ? "✅" : "❌"} {emgNotice.text}
          </div>
        )}
        <form onSubmit={broadcastEmergency} style={{ display:"flex",gap:10,flexWrap:"wrap",alignItems:"flex-end",marginBottom:20 }}>
          <div><label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Date</label>
            <input type="date" value={emgForm.date} onChange={e=>setEmgForm(f=>({...f,date:e.target.value}))} style={emgInp} required /></div>
          <div><label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Start</label>
            <input type="time" value={emgForm.start} onChange={e=>setEmgForm(f=>({...f,start:e.target.value}))} style={emgInp} required /></div>
          <div><label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>End</label>
            <input type="time" value={emgForm.end} onChange={e=>setEmgForm(f=>({...f,end:e.target.value}))} style={emgInp} required /></div>
          <div style={{ flex:"1 1 120px" }}><label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Ambulance</label>
            <input value={emgForm.ambulance} onChange={e=>setEmgForm(f=>({...f,ambulance:e.target.value}))} placeholder="AMB-02" style={{ ...emgInp,width:"100%" }} required /></div>
          <div style={{ flex:"1 1 140px" }}><label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Eligible Role</label>
            <select value={emgForm.role} onChange={e=>setEmgForm(f=>({...f,role:e.target.value}))} style={{ ...emgInp,width:"100%" }}>
              <option value="">Any role</option><option>Paramedic</option><option>EMT</option><option>Driver</option>
            </select>
          </div>
          <button type="submit" style={{ padding:"10px 22px",borderRadius:8,background:C.red,color:"#fff",fontWeight:700,fontSize:13,border:"none",cursor:"pointer" }}>🚨 Broadcast</button>
        </form>

        {broadcasts.length===0 ? (
          <div style={{ textAlign:"center",padding:"16px 0",color:C.muted,fontSize:13 }}>No emergency broadcasts sent yet.</div>
        ) : (
          <table style={{ width:"100%",borderCollapse:"collapse",fontSize:13 }}>
            <thead><tr>{["Date","Time","Ambulance","Role","Status","Filled By","Responses"].map(h=><th key={h} style={TH}>{h}</th>)}</tr></thead>
            <tbody>
              {broadcasts.slice().reverse().map(b=>{
                const responses = b.responses || [];
                const accepted  = responses.filter(r=>r.status==="accepted").length;
                const declined  = responses.filter(r=>r.status==="declined").length;
                const pending   = responses.filter(r=>r.status==="sent").length;
                const isOpen    = expandedBroadcast === b.id;
                return (
                  <Fragment key={b.id}>
                    <tr onClick={()=>setExpandedBroadcast(isOpen ? null : b.id)} style={{ cursor:"pointer" }}>
                      <td style={TD}>{b.date}</td>
                      <td style={TD}>{b.start}–{b.end}</td>
                      <td style={TD}>{b.ambulance}</td>
                      <td style={TD}>{b.role}</td>
                      <td style={TD}><Badge label={b.status} color={emgStatusColor[b.status]||C.muted} /></td>
                      <td style={TD}>{b.claimedBy ? staffName(b.claimedBy) : "—"}</td>
                      <td style={{ ...TD,fontSize:11.5 }}>✅ {accepted} · ❌ {declined} · ⏳ {pending} &nbsp; {isOpen ? "▲" : "▼"}</td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={7} style={{ ...TD,background:C.cardDeep,padding:"12px 20px" }}>
                          {responses.length === 0 ? (
                            <div style={{ fontSize:12,color:C.muted }}>No candidates were eligible for this broadcast.</div>
                          ) : (
                            <table style={{ width:"100%",borderCollapse:"collapse",fontSize:12.5 }}>
                              <thead><tr>{["Staff","Status","Sent At","Responded At"].map(h=><th key={h} style={{...TH,padding:"6px 10px"}}>{h}</th>)}</tr></thead>
                              <tbody>
                                {responses.map(r=>(
                                  <tr key={r.staffId}>
                                    <td style={{...TD,padding:"6px 10px"}}>{staffName(r.staffId)}</td>
                                    <td style={{...TD,padding:"6px 10px"}}><Badge label={r.status} color={{sent:C.yellow,accepted:C.green,declined:C.red}[r.status]||C.muted} /></td>
                                    <td style={{...TD,padding:"6px 10px",fontSize:11,color:C.muted}}>{new Date(r.sentAt).toLocaleTimeString()}</td>
                                    <td style={{...TD,padding:"6px 10px",fontSize:11,color:C.muted}}>{r.respondedAt ? new Date(r.respondedAt).toLocaleTimeString() : "—"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </SCard>
    </>
  );
}

function ConflictsTab() {
  const conflicts = [
    { id:"C-001",type:"Double Booking",     staff:"Nur Aisyah",  shift1:"AMB-01 08:00–20:00",shift2:"AMB-03 07:00–19:00",date:"25 May 2025",severity:"High",   sc:C.red },
    { id:"C-002",type:"Overtime Breach",    staff:"Kumar Raj",   shift1:"AMB-02 07:00–19:00",shift2:"Extended +2hrs",    date:"25 May 2025",severity:"Medium", sc:C.orange },
    { id:"C-003",type:"Rest Period Breach", staff:"Daniel Tan",  shift1:"AMB-01 20:00 end",   shift2:"Next shift 04:00", date:"26 May 2025",severity:"High",   sc:C.red },
    { id:"C-004",type:"Understaffed Crew",  staff:"AMB-04 crew", shift1:"06:00–18:00",         shift2:"Missing medic",    date:"25 May 2025",severity:"Medium", sc:C.orange },
    { id:"C-005",type:"Skill Mismatch",     staff:"Reza Malik",  shift1:"AMB-04 driver slot",  shift2:"Req. paramedic",  date:"27 May 2025",severity:"Low",    sc:C.yellow },
  ];
  const summary = [
    { count:2,label:"High Severity",col:C.red },
    { count:2,label:"Medium Severity",col:C.orange },
    { count:1,label:"Low Severity",col:C.yellow },
    { count:5,label:"Total Conflicts",col:C.indigo },
  ];
  return (
    <>
      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:14,marginBottom:20 }}>
        {summary.map(s=>(
          <Card key={s.label} g={G.orange} style={{ padding:"18px 20px" }}>
            <div style={{ fontSize:28,fontWeight:800,color:s.col,marginBottom:4 }}>{s.count}</div>
            <div style={{ fontSize:12,color:C.muted }}>{s.label}</div>
          </Card>
        ))}
      </div>
      <SCard title="⚠️ Active Scheduling Conflicts" sub="Auto-detected conflicts requiring immediate attention" g={G.orange}>
        <table style={{ width:"100%",borderCollapse:"collapse",fontSize:13 }}>
          <thead><tr>{["ID","Type","Staff / Unit","Shift 1","Shift 2","Date","Severity"].map(h=><th key={h} style={TH}>{h}</th>)}</tr></thead>
          <tbody>
            {conflicts.map(r=>(
              <tr key={r.id}>
                <td style={{ ...TD,fontWeight:700,color:C.muted,fontSize:11 }}>{r.id}</td>
                <td style={{ ...TD,fontWeight:600,color:C.text }}>{r.type}</td>
                <td style={TD}>{r.staff}</td>
                <td style={{ ...TD,fontSize:12 }}>{r.shift1}</td>
                <td style={{ ...TD,fontSize:12 }}>{r.shift2}</td>
                <td style={{ ...TD,fontSize:12,color:C.muted }}>{r.date}</td>
                <td style={TD}><Badge label={r.severity} color={r.sc} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </SCard>
      <SCard title="📊 Conflict Breakdown by Type" g={G.blue}>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:12 }}>
          {[
            { type:"Double Booking",count:1,pct:60,col:C.red },
            { type:"Overtime Breach",count:1,pct:40,col:C.orange },
            { type:"Rest Period Breach",count:1,pct:80,col:C.red },
            { type:"Understaffed Crew",count:1,pct:50,col:C.orange },
            { type:"Skill Mismatch",count:1,pct:30,col:C.yellow },
          ].map(b=>(
            <div key={b.type} style={{ background:C.cardDeep,borderRadius:10,padding:"14px",border:`1px solid ${C.border}` }}>
              <div style={{ display:"flex",justifyContent:"space-between",marginBottom:8 }}>
                <span style={{ fontSize:12.5,fontWeight:600,color:C.text }}>{b.type}</span>
                <span style={{ fontSize:12,color:b.col,fontWeight:700 }}>{b.count}</span>
              </div>
              <div style={{ height:6,borderRadius:3,background:C.border,overflow:"hidden" }}>
                <div style={{ height:"100%",width:`${b.pct}%`,background:b.col,borderRadius:3 }} />
              </div>
            </div>
          ))}
        </div>
      </SCard>
    </>
  );
}

const PATTERN_DAYS = [
  { key:"mon", label:"Monday" }, { key:"tue", label:"Tuesday" }, { key:"wed", label:"Wednesday" },
  { key:"thu", label:"Thursday" }, { key:"fri", label:"Friday" }, { key:"sat", label:"Saturday" }, { key:"sun", label:"Sunday" },
];
const BLANK_PATTERN = Object.fromEntries(PATTERN_DAYS.map(d => [d.key, null]));

function summarizePattern(pattern) {
  if (!pattern) return "No pattern set";
  const working = PATTERN_DAYS.filter(d => pattern[d.key]).map(d => d.label.slice(0,3));
  return working.length ? working.join(", ") : "All days OFF";
}

function EmployeesTab() {
  const [staffList, setStaffList] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [form, setForm]           = useState({ name:"", phone:"", role:"Paramedic" });
  const [saving, setSaving]       = useState(false);

  const [editingStaff, setEditingStaff] = useState(null); // staff object being edited, or null
  const [patternDraft, setPatternDraft] = useState(BLANK_PATTERN);
  const [savingPattern, setSavingPattern] = useState(false);

  function fetchStaff() {
    setLoading(true);
    http.get("/api/staff").then(data => { setStaffList(data); setLoading(false); }).catch(()=>setLoading(false));
  }
  useEffect(() => { fetchStaff(); }, []);

  async function addStaff(e) {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) return;
    setSaving(true);
    await http.post("/api/staff", form);
    setForm({ name:"", phone:"", role:"Paramedic" });
    setSaving(false);
    fetchStaff();
  }

  function openPatternEditor(person) {
    setEditingStaff(person);
    setPatternDraft(person.pattern || BLANK_PATTERN);
  }

  function toggleDay(key, working) {
    setPatternDraft(p => ({ ...p, [key]: working ? { start:"08:00", end:"20:00", ambulance:"AMB-01" } : null }));
  }

  function updateDaySlot(key, field, value) {
    setPatternDraft(p => ({ ...p, [key]: { ...p[key], [field]: value } }));
  }

  async function savePattern() {
    setSavingPattern(true);
    await http.put(`/api/staff/${editingStaff.id}/pattern`, { pattern: patternDraft });
    setSavingPattern(false);
    setEditingStaff(null);
    fetchStaff();
  }

  const inp = { background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:8,padding:"9px 12px",color:C.text,fontSize:13,outline:"none" };

  return (
    <>
      <SCard title="➕ Add Staff Member" sub="Their WhatsApp number is used for leave, schedule, and emergency shift notifications" g={G.purple}>
        <form onSubmit={addStaff} style={{ display:"flex",gap:10,flexWrap:"wrap",alignItems:"flex-end" }}>
          <div style={{ flex:"1 1 180px" }}>
            <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Full Name</label>
            <input value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="e.g. Sarah Lim" style={{ ...inp,width:"100%",boxSizing:"border-box" }} required />
          </div>
          <div style={{ flex:"1 1 160px" }}>
            <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>WhatsApp Number</label>
            <input value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))} placeholder="e.g. 6591234567" style={{ ...inp,width:"100%",boxSizing:"border-box" }} required />
          </div>
          <div style={{ flex:"1 1 140px" }}>
            <label style={{ fontSize:11.5,color:C.sub,display:"block",marginBottom:5 }}>Role</label>
            <select value={form.role} onChange={e=>setForm(f=>({...f,role:e.target.value}))} style={{ ...inp,width:"100%" }}>
              <option>Paramedic</option><option>EMT</option><option>Driver</option>
            </select>
          </div>
          <button type="submit" disabled={saving} style={{ padding:"10px 22px",borderRadius:8,background:C.indigo,color:"#fff",fontWeight:700,fontSize:13,border:"none",cursor:"pointer" }}>
            {saving ? "Adding..." : "Add Staff"}
          </button>
        </form>
      </SCard>

      <SCard title="👥 Staff Directory" sub={`${staffList.length} staff on record — set a weekly pattern once and their schedule is sent automatically, every week`} g={G.blue}>
        {loading ? (
          <div style={{ textAlign:"center",padding:"32px 0",color:C.muted,fontSize:13 }}>Loading...</div>
        ) : staffList.length===0 ? (
          <div style={{ textAlign:"center",padding:"32px 0",color:C.muted,fontSize:13 }}>No staff added yet.</div>
        ) : (
          <table style={{ width:"100%",borderCollapse:"collapse",fontSize:13 }}>
            <thead><tr>{["ID","Name","Role","WhatsApp Number","Weekly Pattern",""].map(h=><th key={h} style={TH}>{h}</th>)}</tr></thead>
            <tbody>
              {staffList.map(s=>(
                <tr key={s.id}>
                  <td style={{ ...TD,fontWeight:700,color:C.muted,fontSize:11 }}>{s.id}</td>
                  <td style={{ ...TD,fontWeight:600,color:C.text }}>{s.name}</td>
                  <td style={TD}><Badge label={s.role} color={C.indigo} /></td>
                  <td style={TD}>{s.phone}</td>
                  <td style={{ ...TD,fontSize:11.5,color:C.muted }}>{summarizePattern(s.pattern)}</td>
                  <td style={TD}>
                    <button onClick={()=>openPatternEditor(s)} style={{ padding:"5px 12px",borderRadius:6,background:C.indigo+"18",border:`1px solid ${C.indigo}`,color:C.indigo,fontSize:11,fontWeight:600,cursor:"pointer" }}>
                      Set Pattern
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </SCard>

      {editingStaff && (
        <div style={{ position:"fixed",inset:0,background:"rgba(0,0,0,0.4)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:100 }}>
          <div style={{ background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:14,padding:"28px 32px",width:520,maxHeight:"80vh",overflowY:"auto",boxShadow:shadowMd }}>
            <div style={{ fontSize:16,fontWeight:700,color:C.text,marginBottom:4 }}>Weekly Shift Pattern — {editingStaff.name}</div>
            <div style={{ fontSize:12,color:C.muted,marginBottom:16 }}>This repeats every week. The system auto-sends it to {editingStaff.name} — no manual release needed.</div>
            {PATTERN_DAYS.map(({ key, label }) => {
              const slot = patternDraft[key];
              return (
                <div key={key} style={{ display:"flex",alignItems:"center",gap:10,padding:"8px 0",borderBottom:`1px solid ${C.border}` }}>
                  <label style={{ display:"flex",alignItems:"center",gap:6,width:110,fontSize:12.5,color:C.text,cursor:"pointer" }}>
                    <input type="checkbox" checked={!!slot} onChange={e=>toggleDay(key, e.target.checked)} />
                    {label}
                  </label>
                  {slot ? (
                    <div style={{ display:"flex",gap:6,flex:1 }}>
                      <input type="time" value={slot.start} onChange={e=>updateDaySlot(key,"start",e.target.value)} style={{ ...inp,flex:1 }} />
                      <input type="time" value={slot.end} onChange={e=>updateDaySlot(key,"end",e.target.value)} style={{ ...inp,flex:1 }} />
                      <input value={slot.ambulance} onChange={e=>updateDaySlot(key,"ambulance",e.target.value)} placeholder="AMB-01" style={{ ...inp,flex:1 }} />
                    </div>
                  ) : (
                    <div style={{ flex:1,fontSize:12,color:C.muted }}>OFF</div>
                  )}
                </div>
              );
            })}
            <div style={{ display:"flex",gap:10,marginTop:20,justifyContent:"flex-end" }}>
              <button onClick={()=>setEditingStaff(null)} style={{ padding:"9px 20px",borderRadius:8,background:"transparent",border:`1px solid ${C.border}`,color:C.sub,fontSize:13,cursor:"pointer" }}>Cancel</button>
              <button onClick={savePattern} disabled={savingPattern} style={{ padding:"9px 20px",borderRadius:8,background:C.indigo,border:"none",color:"#fff",fontSize:13,fontWeight:600,cursor:"pointer" }}>
                {savingPattern ? "Saving..." : "Save Pattern"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ═══════════════════════════════
   DASHBOARD SHELL
   ═══════════════════════════════ */
function DashboardShell({ onLogout }) {
  const [tab,setTab]=useState("dashboard");
  const [showSignOut,setShowSignOut]=useState(false);
  const content = { dashboard:<DashboardTab/>,scheduler:<SchedulerTab/>,leave:<LeaveTab/>,conflicts:<ConflictsTab/>,employees:<EmployeesTab/> };
  const titles  = { dashboard:"Workforce Dashboard",scheduler:"Auto Scheduler",leave:"Leave & Emergency",conflicts:"Conflict Detection",employees:"Employee Database" };
  const subs    = { dashboard:"Real-time ambulance manpower visibility and roster coverage",scheduler:"AI-powered shift scheduling based on availability and demand",leave:"Manage leave applications and broadcast emergency shift coverage via WhatsApp",conflicts:"Auto-detected scheduling conflicts requiring attention",employees:"Staff profiles, certifications and employment records" };

  return (
    <div style={{ display:"flex",height:"100vh",background:C.bg,fontFamily:"'Inter','Segoe UI',sans-serif",color:C.text,overflow:"hidden" }} onClick={()=>setShowSignOut(false)}>
      {/* SIDEBAR — dark indigo matching login left panel */}
      <div style={{ width:220,background:C.sidebar,display:"flex",flexDirection:"column",flexShrink:0 }}>
        <div style={{ padding:"18px 16px 14px",borderBottom:"1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ width:38,height:38,borderRadius:"50%",background:"rgba(255,255,255,0.15)",marginBottom:8,display:"flex",alignItems:"center",justifyContent:"center" }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
          </div>
          <div style={{ fontSize:13.5,fontWeight:700,color:"#ffffff",lineHeight:1.2 }}>MediFlow</div>
          <div style={{ fontSize:10.5,color:"rgba(255,255,255,0.4)",marginTop:2 }}>Emergencies F&amp;R</div>
        </div>
        <nav style={{ flex:1,padding:"10px 8px" }}>
          {TABS.map(t=>(
            <div key={t.id} onClick={()=>setTab(t.id)} style={{ display:"flex",alignItems:"center",padding:"9px 12px",borderRadius:8,cursor:"pointer",marginBottom:2,background:tab===t.id?"rgba(255,255,255,0.12)":"transparent",color:tab===t.id?"#ffffff":"rgba(255,255,255,0.5)",fontWeight:tab===t.id?700:400,fontSize:13,border:tab===t.id?"1px solid rgba(255,255,255,0.15)":"1px solid transparent",transition:"all 0.15s" }}>
              {t.label}
            </div>
          ))}
        </nav>
        <div style={{ padding:"12px 14px",borderTop:"1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize:10.5,color:"rgba(255,255,255,0.25)",textAlign:"center" }}>v1.0 · emergencies.com.sg</div>
        </div>
      </div>

      {/* MAIN — white content area */}
      <div style={{ flex:1,display:"flex",flexDirection:"column",overflow:"hidden" }}>
        {/* TOPBAR */}
        <div style={{ background:"#ffffff",borderBottom:`1px solid ${C.border}`,padding:"0 28px",height:56,display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0,boxShadow:shadow }}>
          <div style={{ fontSize:11,color:C.muted }}>
            <div style={{ fontSize:10 }}>Today</div>
            <div style={{ fontWeight:600,color:C.sub }}>Mon, May 25</div>
          </div>
          <div style={{ position:"relative" }} onClick={e=>{ e.stopPropagation(); setShowSignOut(v=>!v); }}>
            <div style={{ display:"flex",alignItems:"center",gap:8,cursor:"pointer",padding:"4px 6px",borderRadius:8,transition:"background 0.15s" }}>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:12,fontWeight:600,color:C.text }}>MediFlow</div>
                <div style={{ fontSize:10,color:C.muted }}>Operations Director</div>
              </div>
              <div style={{ width:34,height:34,borderRadius:"50%",background:C.indigo,display:"flex",alignItems:"center",justifyContent:"center" }}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
              </div>
            </div>
            {showSignOut && (
              <div style={{ position:"absolute",top:"calc(100% + 6px)",right:0,background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:10,boxShadow:"0 8px 24px rgba(0,0,0,0.12)",minWidth:160,zIndex:100,overflow:"hidden" }}>
                <div style={{ padding:"10px 14px 6px",borderBottom:`1px solid ${C.border}` }}>
                  <div style={{ fontSize:11,fontWeight:600,color:C.text }}>MediFlow</div>
                  <div style={{ fontSize:10,color:C.muted }}>Operations Director</div>
                </div>
                <div style={{ padding:"6px" }}>
                  <button onClick={onLogout} style={{ width:"100%",padding:"8px 10px",borderRadius:7,border:"none",background:"transparent",color:"#e53e3e",fontSize:12,fontWeight:500,cursor:"pointer",display:"flex",alignItems:"center",gap:7,textAlign:"left" }}>
                    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M6 2H3a1 1 0 00-1 1v10a1 1 0 001 1h3"/><path d="M11 11l3-3-3-3"/><path d="M14 8H6"/></svg>
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* CONTENT */}
        <div style={{ flex:1,overflowY:"auto",padding:"28px 32px",background:C.bg }}>
          <div style={{ fontSize:24,fontWeight:800,color:C.text,marginBottom:4 }}>{titles[tab]}</div>
          <div style={{ fontSize:12.5,color:C.muted,marginBottom:24 }}>{subs[tab]}</div>
          {content[tab]}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════
   PUBLIC NAVBAR
   ═══════════════════════════════ */
function PublicNav({ active, onNav, onLoginClick }) {
  const NAV = [{ id:"home",label:"Home" },{ id:"about",label:"About Us" },{ id:"contact",label:"Contact Us" }];
  return (
    <div style={{ position:"sticky",top:0,zIndex:50,background:"rgba(255,255,255,0.95)",backdropFilter:"blur(14px)",borderBottom:`1px solid ${C.border}`,boxShadow:shadow }}>
      <div style={{ maxWidth:960,margin:"0 auto",padding:"0 32px",height:60,display:"flex",alignItems:"center",justifyContent:"space-between" }}>
        <div style={{ display:"flex",alignItems:"center",gap:12,flexShrink:0 }}>
          <div style={{ width:36,height:36,borderRadius:"50%",background:C.indigo,display:"flex",alignItems:"center",justifyContent:"center" }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
          </div>
          <div>
            <div style={{ fontSize:14,fontWeight:700,color:C.text,lineHeight:1.2 }}>Emergencies F&amp;R</div>
            <div style={{ fontSize:10,color:C.muted }}>MediFlow Platform</div>
          </div>
        </div>
        <nav style={{ display:"flex",alignItems:"center",gap:2 }}>
          {NAV.map(s=>(
            <button key={s.id} onClick={()=>onNav(s.id)} style={{ padding:"7px 18px",borderRadius:8,border:"none",cursor:"pointer",fontSize:13,fontWeight:active===s.id?600:400,background:active===s.id?`${C.indigo}12`:"transparent",color:active===s.id?C.indigo:C.sub,transition:"all 0.15s" }}>{s.label}</button>
          ))}
        </nav>
        <div style={{ display:"flex",alignItems:"center",gap:12,flexShrink:0 }}>
          <div style={{ fontSize:11,color:C.muted,textAlign:"right" }}>
            <div style={{ fontSize:10 }}>Today</div>
            <div style={{ fontWeight:600,color:C.sub }}>Mon, May 25</div>
          </div>
          <div style={{ width:1,height:22,background:C.border }} />
          <button onClick={onLoginClick} style={{ display:"flex",alignItems:"center",gap:7,padding:"8px 18px",borderRadius:9,cursor:"pointer",fontSize:13,fontWeight:600,background:C.indigo,color:"#fff",border:"none",boxShadow:`0 4px 14px ${C.indigo}40` }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            Login
          </button>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════
   PARAMEDIC / DRIVER PORTAL
   ═══════════════════════════════ */
const MOCK_STAFF = {
  name:"John Tan", role:"Paramedic", station:"Bedok Station",
  employeeId:"EMP-0124", email:"johntan@efar.com.sg",
  phone:"+65 9123 4567", emergencyContact:"Venkatesh R · +65 8765 4321",
};

const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DAY_NAMES   = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

const SCHEDULE = {
  // ── June ──────────────────────────────────────────────────────────────────
  "2026-06-01":{ type:"morning", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-06-03":{ type:"night",   ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-06-04":{ type:"night",   ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-06-06":{ type:"morning", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-06-08":{ type:"morning", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-06-10":{ type:"leave_approved", leaveType:"Annual Leave" },
  "2026-06-11":{ type:"leave_approved", leaveType:"Annual Leave" },
  "2026-06-13":{ type:"morning", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  "2026-06-15":{ type:"night",   ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-06-16":{ type:"night",   ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-06-18":{ type:"morning", ambulance:"AMB-01", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-06-21":{ type:"morning", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-06-22":{ type:"night",   ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-06-23":{ type:"night",   ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-06-25":{ type:"morning", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-06-27":{ type:"leave_pending", leaveType:"Medical Leave" },
  "2026-06-28":{ type:"leave_pending", leaveType:"Medical Leave" },
  "2026-06-29":{ type:"morning", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },

  // ── July ──────────────────────────────────────────────────────────────────
  // Wk Jun30-Jul4  (Wed-Fri shifts)
  "2026-07-01":{ type:"morning", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-07-02":{ type:"morning", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-07-03":{ type:"morning", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Jul6-10
  "2026-07-06":{ type:"night",   ambulance:"AMB-01", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-07-07":{ type:"night",   ambulance:"AMB-02", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-07-08":{ type:"morning", ambulance:"AMB-03", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-07-09":{ type:"morning", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-07-10":{ type:"morning", ambulance:"AMB-02", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Jul13-17
  "2026-07-13":{ type:"morning", ambulance:"AMB-03", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-07-14":{ type:"night",   ambulance:"AMB-01", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-07-15":{ type:"night",   ambulance:"AMB-02", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-07-16":{ type:"leave_approved", leaveType:"Annual Leave" },
  "2026-07-17":{ type:"morning", ambulance:"AMB-03", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  // Weekend
  "2026-07-18":{ type:"morning", ambulance:"AMB-01", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Jul20-24
  "2026-07-20":{ type:"night",   ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-07-21":{ type:"night",   ambulance:"AMB-03", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-07-22":{ type:"morning", ambulance:"AMB-01", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-07-23":{ type:"morning", ambulance:"AMB-02", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-07-24":{ type:"morning", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Jul27-31
  "2026-07-27":{ type:"morning", ambulance:"AMB-01", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-07-28":{ type:"night",   ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-07-29":{ type:"night",   ambulance:"AMB-03", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-07-30":{ type:"morning", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-07-31":{ type:"morning", ambulance:"AMB-02", partner:"Reza Malik",  partnerRole:"Driver"    },

  // ── August ────────────────────────────────────────────────────────────────
  // Wk Aug3-7
  "2026-08-03":{ type:"morning", ambulance:"AMB-01", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-08-04":{ type:"morning", ambulance:"AMB-03", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-08-05":{ type:"night",   ambulance:"AMB-02", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-08-06":{ type:"night",   ambulance:"AMB-01", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-08-07":{ type:"morning", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  // National Day public holiday
  "2026-08-09":{ type:"leave_approved", leaveType:"National Day" },
  // Wk Aug10-14
  "2026-08-10":{ type:"morning", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-08-11":{ type:"morning", ambulance:"AMB-01", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-08-12":{ type:"night",   ambulance:"AMB-03", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-08-13":{ type:"night",   ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-08-14":{ type:"morning", ambulance:"AMB-01", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Aug17-21
  "2026-08-17":{ type:"morning", ambulance:"AMB-03", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-08-18":{ type:"morning", ambulance:"AMB-01", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-08-19":{ type:"morning", ambulance:"AMB-02", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-08-20":{ type:"night",   ambulance:"AMB-03", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-08-21":{ type:"night",   ambulance:"AMB-01", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Leave block
  "2026-08-22":{ type:"leave_approved", leaveType:"Annual Leave" },
  "2026-08-23":{ type:"leave_approved", leaveType:"Annual Leave" },
  // Wk Aug24-28
  "2026-08-24":{ type:"morning", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-08-25":{ type:"night",   ambulance:"AMB-03", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-08-26":{ type:"night",   ambulance:"AMB-01", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-08-27":{ type:"morning", ambulance:"AMB-02", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-08-28":{ type:"morning", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Aug31
  "2026-08-31":{ type:"morning", ambulance:"AMB-01", partner:"Kumar Raj",   partnerRole:"Paramedic" },

  // ── September ─────────────────────────────────────────────────────────────
  // Wk Sep1-5
  "2026-09-01":{ type:"morning", ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-09-02":{ type:"night",   ambulance:"AMB-03", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-09-03":{ type:"night",   ambulance:"AMB-01", partner:"Reza Malik",  partnerRole:"Driver"    },
  "2026-09-04":{ type:"morning", ambulance:"AMB-02", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  // Wk Sep7-11
  "2026-09-07":{ type:"morning", ambulance:"AMB-03", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-09-08":{ type:"morning", ambulance:"AMB-01", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-09-09":{ type:"night",   ambulance:"AMB-02", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-09-10":{ type:"night",   ambulance:"AMB-03", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-09-11":{ type:"morning", ambulance:"AMB-01", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Sep14-18
  "2026-09-14":{ type:"morning", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-09-15":{ type:"morning", ambulance:"AMB-03", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-09-16":{ type:"night",   ambulance:"AMB-01", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-09-17":{ type:"leave_approved", leaveType:"Annual Leave" },
  "2026-09-18":{ type:"morning", ambulance:"AMB-02", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  // Weekend
  "2026-09-19":{ type:"morning", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  // Wk Sep21-25
  "2026-09-21":{ type:"night",   ambulance:"AMB-01", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-09-22":{ type:"night",   ambulance:"AMB-02", partner:"Daniel Tan",  partnerRole:"Driver"    },
  "2026-09-23":{ type:"morning", ambulance:"AMB-03", partner:"Sarah Lim",   partnerRole:"EMT"       },
  "2026-09-24":{ type:"morning", ambulance:"AMB-01", partner:"Nur Aisyah",  partnerRole:"Paramedic" },
  "2026-09-25":{ type:"leave_approved", leaveType:"Annual Leave" },
  // Wk Sep28-30
  "2026-09-28":{ type:"morning", ambulance:"AMB-02", partner:"Kumar Raj",   partnerRole:"Paramedic" },
  "2026-09-29":{ type:"morning", ambulance:"AMB-03", partner:"Reza Malik",  partnerRole:"Driver"    },
  "2026-09-30":{ type:"night",   ambulance:"AMB-01", partner:"Daniel Tan",  partnerRole:"Driver"    },
};

function shiftMeta(type) {
  if(type==="morning")       return { label:"Morning Shift", time:"08:00 – 20:00", color:C.indigo  };
  if(type==="night")         return { label:"Night Shift",   time:"20:00 – 08:00", color:"#312e81" };
  if(type==="leave_approved")return { label:"Approved Leave",time:"",             color:C.green   };
  if(type==="leave_pending") return { label:"Pending Leave", time:"",             color:C.yellow  };
  return                            { label:"Rest Day",      time:"",             color:C.muted   };
}

function dateKey(y,m,d){ return `${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`; }

const CREW_PAIRS = [
  [{ name:"Marcus Ho",      role:"Driver"    }, { name:"Priya Nair",     role:"Paramedic" }],
  [{ name:"Wei Jian",       role:"EMT"       }, { name:"Siti Rahimah",   role:"Paramedic" }],
  [{ name:"Jamal Hassan",   role:"Driver"    }, { name:"Mei Lin",        role:"EMT"       }],
  [{ name:"Ryan Chong",     role:"Paramedic" }, { name:"Fatimah Zahra",  role:"Driver"    }],
  [{ name:"Lim Kah Wai",   role:"EMT"       }, { name:"Deepa Krishnan", role:"Paramedic" }],
];

function getDayCrews(dateStr, myAmbulance) {
  const d   = new Date(dateStr + "T00:00:00");
  const dow = d.getDay();
  if (dow === 0 || dow === 6) return [];
  const others = ["AMB-01","AMB-02","AMB-03"].filter(a => a !== myAmbulance);
  const seed   = d.getDate() + d.getMonth() * 7;
  return others.map((amb, i) => ({ ambulance: amb, members: CREW_PAIRS[(seed + i * 2) % CREW_PAIRS.length] }));
}

/* ── Paramedic: Dashboard tab ── */
function PaDashboardTab({ staff }) {
  const today = new Date();
  const upcoming = Object.entries(SCHEDULE)
    .filter(([k,v])=> new Date(k) >= today && (v.type==="morning"||v.type==="night"))
    .sort(([a],[b])=>a.localeCompare(b));
  const nextEntry  = upcoming[0];
  const nextShift  = nextEntry ? nextEntry[1] : null;
  const nextDate   = nextEntry ? nextEntry[0] : null;
  const workDays   = Object.values(SCHEDULE).filter(v=>v.type==="morning"||v.type==="night").length;
  const apvLeave   = Object.values(SCHEDULE).filter(v=>v.type==="leave_approved").length;
  const pendLeave  = Object.values(SCHEDULE).filter(v=>v.type==="leave_pending").length;
  const remainAL   = 14 - apvLeave;

  return (
    <>
      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:20 }}>
        {/* Next shift */}
        <Card g={G.indigo} style={{ padding:"22px 24px" }}>
          <div style={{ fontSize:11,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8 }}>Next Upcoming Shift</div>
          {nextShift ? (
            <>
              <div style={{ fontSize:22,fontWeight:800,color:C.indigo,marginBottom:4 }}>
                {new Date(nextDate+"T00:00:00").toLocaleDateString("en-SG",{weekday:"short",day:"numeric",month:"short"})}
              </div>
              <div style={{ fontSize:13,color:C.sub,marginBottom:6 }}>{shiftMeta(nextShift.type).time}</div>
              <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
                <Badge label={shiftMeta(nextShift.type).label} color={shiftMeta(nextShift.type).color} />
                <Badge label={nextShift.ambulance} color={C.teal} />
                <Badge label={`With ${nextShift.partner}`} color={C.purple} />
              </div>
            </>
          ) : (
            <div style={{ fontSize:13,color:C.muted }}>No upcoming shifts scheduled.</div>
          )}
        </Card>
        {/* Station */}
        <Card g={G.teal} style={{ padding:"22px 24px" }}>
          <div style={{ fontSize:11,color:C.muted,textTransform:"uppercase",letterSpacing:"0.08em",marginBottom:8 }}>Assigned Station</div>
          <div style={{ fontSize:22,fontWeight:800,color:C.teal,marginBottom:4 }}>{staff.station}</div>
          <div style={{ fontSize:13,color:C.sub,marginBottom:6 }}>Employee ID: {staff.employeeId}</div>
          <Badge label={staff.role} color={C.indigo} />
        </Card>
      </div>

      {/* Stats */}
      <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:14,marginBottom:20 }}>
        {[
          ["Working Days",workDays,C.indigo,G.indigo],
          ["Approved Leave",apvLeave,C.green,G.teal],
          ["Pending Leave",pendLeave,C.yellow,G.orange],
          ["Remaining AL",remainAL,C.purple,G.indigoSoft],
        ].map(([l,v,col,g])=>(
          <Card key={l} g={g} style={{ padding:"18px 20px" }}>
            <div style={{ fontSize:28,fontWeight:800,color:col,marginBottom:4 }}>{v}</div>
            <div style={{ fontSize:12,color:C.muted }}>{l}</div>
          </Card>
        ))}
      </div>

      {/* Upcoming shifts list */}
      <SCard title="📅 Upcoming Working Shifts" sub="Next scheduled shifts in chronological order" g={G.indigo}>
        {upcoming.length===0 ? (
          <div style={{ textAlign:"center",padding:"24px 0",color:C.muted,fontSize:13 }}>No upcoming shifts.</div>
        ) : (
          <table style={{ width:"100%",borderCollapse:"collapse",fontSize:13 }}>
            <thead><tr>{["Date","Shift Type","Time","Ambulance","Partner","Role"].map(h=><th key={h} style={TH}>{h}</th>)}</tr></thead>
            <tbody>
              {upcoming.slice(0,8).map(([k,v])=>{
                const m=shiftMeta(v.type);
                return (
                  <tr key={k}>
                    <td style={{ ...TD,fontWeight:600,color:C.text }}>{new Date(k+"T00:00:00").toLocaleDateString("en-SG",{weekday:"short",day:"numeric",month:"short",year:"numeric"})}</td>
                    <td style={TD}><Badge label={m.label} color={m.color} /></td>
                    <td style={{ ...TD,color:C.muted,fontSize:12 }}>{m.time}</td>
                    <td style={TD}><Badge label={v.ambulance} color={C.teal} /></td>
                    <td style={{ ...TD,fontWeight:500 }}>{v.partner}</td>
                    <td style={{ ...TD,color:C.muted }}>{v.partnerRole}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </SCard>
    </>
  );
}

/* ── Paramedic: Monthly Schedule tab ── */
function PaScheduleTab() {
  const [year,setYear]   = useState(2026);
  const [month,setMonth] = useState(5); // 0-indexed; 5 = June
  const [sel,setSel]     = useState(null);

  function prevMonth(){ if(month===0){setMonth(11);setYear(y=>y-1);}else setMonth(m=>m-1); setSel(null); }
  function nextMonth(){ if(month===11){setMonth(0);setYear(y=>y+1);}else setMonth(m=>m+1); setSel(null); }

  const firstDay  = new Date(year,month,1).getDay();
  const daysInMo  = new Date(year,month+1,0).getDate();
  const cells = Array(firstDay).fill(null).concat(Array.from({length:daysInMo},(_,i)=>i+1));
  while(cells.length%7) cells.push(null);

  const typeColor = { morning:C.indigo, night:"#312e81", leave_approved:C.green, leave_pending:C.yellow };

  return (
    <>
      <SCard title={`📅 ${MONTH_NAMES[month]} ${year}`} g={G.indigo}
        style={{ marginBottom:20 }}
        sub={
          <div style={{ display:"flex",gap:12,alignItems:"center",marginTop:4 }}>
            <button onClick={prevMonth} style={{ padding:"5px 14px",borderRadius:6,background:C.cardDeep,border:`1px solid ${C.border}`,cursor:"pointer",fontSize:13 }}>‹ Prev</button>
            <button onClick={nextMonth} style={{ padding:"5px 14px",borderRadius:6,background:C.cardDeep,border:`1px solid ${C.border}`,cursor:"pointer",fontSize:13 }}>Next ›</button>
          </div>
        }>
        {/* Legend */}
        <div style={{ display:"flex",gap:12,flexWrap:"wrap",marginBottom:16 }}>
          {[["Morning","#6366f1"],["Night","#312e81"],["Approved Leave","#16a34a"],["Pending Leave","#d97706"],["Rest","#9ca3af"]].map(([l,c])=>(
            <span key={l} style={{ display:"flex",alignItems:"center",gap:5,fontSize:11.5,color:C.sub }}>
              <span style={{ width:10,height:10,borderRadius:2,background:c,display:"inline-block" }} />{l}
            </span>
          ))}
        </div>
        {/* Day headers */}
        <div style={{ display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:3,marginBottom:3 }}>
          {DAY_NAMES.map(d=><div key={d} style={{ textAlign:"center",fontSize:11,fontWeight:600,color:C.muted,padding:"4px 0" }}>{d}</div>)}
        </div>
        {/* Calendar cells */}
        <div style={{ display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:3 }}>
          {cells.map((day,i)=>{
            if(!day) return <div key={`e${i}`} />;
            const key = dateKey(year,month,day);
            const entry = SCHEDULE[key];
            const type  = entry?.type || "rest";
            const col   = typeColor[type] || C.muted;
            const isSelected = sel===key;
            const isToday = key==="2026-06-30";
            return (
              <div key={key} onClick={()=>{ if(type!=="rest") setSel(isSelected?null:key); }}
                style={{ minHeight:64,borderRadius:8,padding:"6px 8px",background:isSelected?`${col}25`:`${col}10`,border:`1.5px solid ${isSelected?col:col+"40"}`,cursor:type==="rest"?"default":"pointer",position:"relative",transition:"all 0.12s" }}>
                <div style={{ fontSize:11,fontWeight:700,color:isToday?C.indigo:C.text,marginBottom:2 }}>
                  {day}{isToday&&<span style={{ fontSize:9,marginLeft:3,color:C.indigo,fontWeight:800 }}>TODAY</span>}
                </div>
                {entry && (
                  <div style={{ fontSize:10,fontWeight:600,color:col,lineHeight:1.4 }}>
                    {type==="morning"?"☀️ Morning":type==="night"?"🌙 Night":type==="leave_approved"?"✅ Leave":type==="leave_pending"?"⏳ Pending":""}
                    {entry.ambulance && (() => {
                      const extra = getDayCrews(key, entry.ambulance);
                      return (
                        <div style={{ marginTop:2 }}>
                          <div style={{ color:C.teal,fontWeight:700,fontSize:9 }}>{entry.ambulance}</div>
                          {extra.map(c=>(
                            <div key={c.ambulance} style={{ color:C.muted,fontWeight:400,fontSize:9 }}>{c.ambulance}</div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SCard>

      {/* Detail panel */}
      {sel && SCHEDULE[sel] && (()=>{
        const e=SCHEDULE[sel]; const m=shiftMeta(e.type);
        const d=new Date(sel+"T00:00:00");
        return (
          <SCard title="Shift Details" g={G.indigo}>
            <div style={{ display:"flex",justifyContent:"space-between",alignItems:"flex-start",flexWrap:"wrap",gap:12 }}>
              <div>
                <div style={{ fontSize:18,fontWeight:800,color:C.text,marginBottom:6 }}>
                  {d.toLocaleDateString("en-SG",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}
                </div>
                <div style={{ display:"flex",gap:8,flexWrap:"wrap",marginBottom:10 }}>
                  <Badge label={m.label} color={m.color} />
                  {e.ambulance && <Badge label={e.ambulance} color={C.teal} />}
                  {m.time && <Badge label={m.time} color={C.sub} />}
                </div>
                {e.partner && (() => {
                  const extra = getDayCrews(sel, e.ambulance);
                  const allCrews = [
                    { ambulance:e.ambulance, members:[{ name:MOCK_STAFF.name, role:MOCK_STAFF.role }, { name:e.partner, role:e.partnerRole }], mine:true },
                    ...extra.map(c=>({ ambulance:c.ambulance, members:c.members, mine:false })),
                  ];
                  return (
                    <div style={{ display:"flex",flexDirection:"column",gap:10,marginTop:10 }}>
                      <div style={{ fontSize:12,fontWeight:700,color:C.muted,textTransform:"uppercase",letterSpacing:"0.05em" }}>All Crews on Duty</div>
                      {allCrews.map(c=>(
                        <div key={c.ambulance} style={{ borderRadius:10,border:`1.5px solid ${c.mine?C.indigo+"60":C.border}`,background:c.mine?`${C.indigo}08`:"#fafafa",overflow:"hidden" }}>
                          <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between",padding:"8px 14px",background:c.mine?`${C.indigo}15`:"#f3f4f6",borderBottom:`1px solid ${c.mine?C.indigo+"30":C.border}` }}>
                            <span style={{ fontSize:12,fontWeight:700,color:c.mine?C.indigo:C.sub }}>{c.ambulance}</span>
                            {c.mine && <span style={{ fontSize:10,background:C.indigo,color:"#fff",borderRadius:4,padding:"1px 7px",fontWeight:600 }}>My Crew</span>}
                          </div>
                          <div style={{ padding:"10px 14px",display:"flex",flexDirection:"column",gap:6 }}>
                            {c.members.map((mem,mi)=>(
                              <div key={mi} style={{ display:"flex",alignItems:"center",gap:10 }}>
                                <div style={{ width:30,height:30,borderRadius:"50%",background:c.mine&&mi===0?C.indigo:C.sub,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
                                  <svg width="11" height="11" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
                                </div>
                                <div>
                                  <div style={{ fontSize:13,fontWeight:600,color:C.text }}>{mem.name}</div>
                                  <div style={{ fontSize:11,color:C.muted }}>{mem.role}</div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
                {e.leaveType && <div style={{ marginTop:8,fontSize:13,color:C.sub }}>Leave Type: <strong>{e.leaveType}</strong></div>}
              </div>
              <button onClick={()=>setSel(null)} style={{ padding:"6px 14px",borderRadius:6,border:`1px solid ${C.border}`,background:"transparent",color:C.muted,cursor:"pointer",fontSize:12 }}>✕ Close</button>
            </div>
          </SCard>
        );
      })()}
    </>
  );
}

/* ── Paramedic: Profile tab ── */
function PaProfileTab({ staff }) {
  return (
    <>
      <Card g={G.indigo} style={{ padding:"28px 28px",marginBottom:20,display:"flex",alignItems:"center",gap:24 }}>
        <div style={{ width:72,height:72,borderRadius:"50%",background:G.indigo,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0 }}>
          <svg width="28" height="28" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
        </div>
        <div>
          <div style={{ fontSize:22,fontWeight:800,color:C.text,marginBottom:4 }}>{staff.name}</div>
          <div style={{ display:"flex",gap:8,flexWrap:"wrap" }}>
            <Badge label={staff.role} color={C.indigo} />
            <Badge label={staff.station} color={C.teal} />
            <Badge label="Active" color={C.green} />
          </div>
        </div>
      </Card>
      <div style={{ background:`${C.yellow}12`,border:`1px solid ${C.yellow}40`,borderRadius:10,padding:"12px 18px",marginBottom:20,fontSize:13,color:C.sub }}>
        ℹ️ Profile updates require HR approval. Contact your Operations Director for any changes.
      </div>
      <SCard title="Employee Information" g={G.indigo}>
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:0 }}>
          {[
            ["Employee ID",    staff.employeeId],
            ["Full Name",      staff.name],
            ["Email Address",  staff.email],
            ["Phone Number",   staff.phone],
            ["Role",           staff.role],
            ["Assigned Station",staff.station],
            ["Emergency Contact",staff.emergencyContact,"full"],
          ].map(([label,val,span])=>(
            <div key={label} style={{ gridColumn:span==="full"?"1/-1":"auto",padding:"14px 0",borderBottom:`1px solid ${C.border}`,display:"flex",flexDirection:"column",gap:4 }}>
              <div style={{ fontSize:11,color:C.muted,textTransform:"uppercase",letterSpacing:"0.07em" }}>{label}</div>
              <div style={{ fontSize:13.5,fontWeight:500,color:C.text }}>{val}</div>
            </div>
          ))}
        </div>
      </SCard>
    </>
  );
}

/* ── Paramedic: Settings tab ── */
function PaSettingsTab() {
  const [form,setForm] = useState({ current:"",newPw:"",confirm:"" });
  const [msg, setMsg]  = useState(null); // { type:"success"|"error", text }

  function handleSave() {
    if(!form.current||!form.newPw||!form.confirm){ setMsg({type:"error",text:"All fields are required."}); return; }
    if(form.current!=="password123")              { setMsg({type:"error",text:"Incorrect current password."}); return; }
    if(form.newPw!==form.confirm)                 { setMsg({type:"error",text:"Passwords do not match."}); return; }
    if(form.newPw.length<8)                       { setMsg({type:"error",text:"Password must be at least 8 characters."}); return; }
    setMsg({type:"success",text:"Password updated successfully!"}); setForm({current:"",newPw:"",confirm:""});
  }

  const inp = { width:"100%",background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:8,padding:"10px 14px",color:C.text,fontSize:13,outline:"none",boxSizing:"border-box" };
  const lbl = { fontSize:11.5,fontWeight:500,color:C.sub,display:"block",marginBottom:6 };

  return (
    <SCard title="🔒 Change Password" sub="Update your account password" g={G.indigo} style={{ maxWidth:480 }}>
      {msg && (
        <div style={{ background:msg.type==="success"?`${C.green}12`:`${C.red}12`,border:`1px solid ${msg.type==="success"?C.green:C.red}`,borderRadius:8,padding:"10px 14px",fontSize:12.5,color:msg.type==="success"?C.green:C.red,marginBottom:14 }}>
          {msg.type==="success"?"✅":"❌"} {msg.text}
        </div>
      )}
      <div style={{ marginBottom:14 }}><label style={lbl}>Current Password</label><input type="password" placeholder="••••••••" value={form.current} onChange={e=>setForm(f=>({...f,current:e.target.value}))} style={inp} /></div>
      <div style={{ marginBottom:14 }}><label style={lbl}>New Password</label><input type="password" placeholder="••••••••" value={form.newPw} onChange={e=>setForm(f=>({...f,newPw:e.target.value}))} style={inp} /></div>
      <div style={{ marginBottom:20 }}><label style={lbl}>Confirm New Password</label><input type="password" placeholder="••••••••" value={form.confirm} onChange={e=>setForm(f=>({...f,confirm:e.target.value}))} style={inp} /></div>
      <button onClick={handleSave} style={{ padding:"11px 28px",borderRadius:8,background:C.indigo,color:"#fff",fontWeight:700,fontSize:14,border:"none",cursor:"pointer" }}>Save Changes</button>
    </SCard>
  );
}

/* ── Paramedic shell ── */
const PA_TABS = [
  { id:"dashboard", label:"Dashboard"       },
  { id:"schedule",  label:"Monthly Schedule"},
  { id:"leave",     label:"Apply for Leave" },
  { id:"profile",   label:"Profile"         },
  { id:"settings",  label:"Settings"        },
];

function ParamedicShell({ onLogout }) {
  const [tab,setTab] = useState("dashboard");
  const [showSignOut,setShowSignOut] = useState(false);

  function renderContent() {
    if(tab==="dashboard") return <PaDashboardTab staff={MOCK_STAFF} />;
    if(tab==="schedule")  return <PaScheduleTab />;
    if(tab==="profile")   return <PaProfileTab staff={MOCK_STAFF} />;
    if(tab==="settings")  return <PaSettingsTab />;
    if(tab==="leave") return (
      <SCard title="💬 Apply for Leave via WhatsApp" sub="EFAR uses a WhatsApp bot for leave applications" g={G.indigo}>
        <div style={{ textAlign:"center",padding:"28px 0" }}>
          <div style={{ fontSize:48,marginBottom:16 }}>💬</div>
          <div style={{ fontSize:15,fontWeight:700,color:C.text,marginBottom:8 }}>Submit leave via WhatsApp</div>
          <div style={{ fontSize:13,color:C.muted,maxWidth:360,margin:"0 auto",lineHeight:1.7,marginBottom:24 }}>
            Open WhatsApp and type <strong>leave</strong> to the EFAR Operations Bot. The bot will guide you through the application step by step.
          </div>
          <a href="https://wa.me/15556435278" target="_blank" rel="noreferrer"
            style={{ display:"inline-flex",alignItems:"center",gap:8,padding:"12px 28px",borderRadius:10,background:C.indigo,color:"#fff",fontWeight:700,fontSize:14,textDecoration:"none" }}>
            💬 Open WhatsApp
          </a>
        </div>
      </SCard>
    );
  }

  const titles = { dashboard:"My Dashboard",schedule:"Monthly Schedule",leave:"Apply for Leave",profile:"My Profile",settings:"Settings" };
  const subs   = { dashboard:"Your shifts, stats, and upcoming schedule",schedule:"View your monthly roster and shift details",leave:"Submit leave applications via WhatsApp",profile:"Your employment details and contact information",settings:"Manage your account and password" };

  return (
    <div style={{ display:"flex",height:"100vh",background:C.bg,fontFamily:"'Inter','Segoe UI',sans-serif",color:C.text,overflow:"hidden" }} onClick={()=>setShowSignOut(false)}>
      <div style={{ width:220,background:C.sidebar,display:"flex",flexDirection:"column",flexShrink:0 }}>
        <div style={{ padding:"18px 16px 14px",borderBottom:"1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ width:38,height:38,borderRadius:"50%",background:"rgba(255,255,255,0.15)",marginBottom:8,display:"flex",alignItems:"center",justifyContent:"center" }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
          </div>
          <div style={{ fontSize:13,fontWeight:700,color:"#ffffff",lineHeight:1.2 }}>{MOCK_STAFF.name}</div>
          <div style={{ fontSize:10.5,color:"rgba(255,255,255,0.4)",marginTop:2 }}>{MOCK_STAFF.role} · {MOCK_STAFF.station}</div>
        </div>
        <nav style={{ flex:1,padding:"10px 8px" }}>
          {PA_TABS.map(t=>(
            <div key={t.id} onClick={()=>setTab(t.id)} style={{ display:"flex",alignItems:"center",padding:"9px 12px",borderRadius:8,cursor:"pointer",marginBottom:2,background:tab===t.id?"rgba(255,255,255,0.12)":"transparent",color:tab===t.id?"#ffffff":"rgba(255,255,255,0.5)",fontWeight:tab===t.id?700:400,fontSize:13,border:tab===t.id?"1px solid rgba(255,255,255,0.15)":"1px solid transparent" }}>
              {t.label}
            </div>
          ))}
        </nav>
        <div style={{ padding:"12px 14px",borderTop:"1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ fontSize:10.5,color:"rgba(255,255,255,0.25)",textAlign:"center" }}>v1.0 · EFAR Staff Portal</div>
        </div>
      </div>
      <div style={{ flex:1,display:"flex",flexDirection:"column",overflow:"hidden" }}>
        <div style={{ background:"#ffffff",borderBottom:`1px solid ${C.border}`,padding:"0 28px",height:56,display:"flex",alignItems:"center",justifyContent:"space-between",flexShrink:0,boxShadow:shadow }}>
          <div style={{ fontSize:11,color:C.muted }}><div style={{ fontSize:10 }}>Today</div><div style={{ fontWeight:600,color:C.sub }}>Mon, Jun 30</div></div>
          <div style={{ position:"relative" }} onClick={e=>{ e.stopPropagation(); setShowSignOut(v=>!v); }}>
            <div style={{ display:"flex",alignItems:"center",gap:8,cursor:"pointer",padding:"4px 6px",borderRadius:8 }}>
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:12,fontWeight:600,color:C.text }}>{MOCK_STAFF.name}</div>
                <div style={{ fontSize:10,color:C.muted }}>{MOCK_STAFF.role}</div>
              </div>
              <div style={{ width:34,height:34,borderRadius:"50%",background:C.indigo,display:"flex",alignItems:"center",justifyContent:"center" }}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round"><line x1="7" y1="1" x2="7" y2="13"/><line x1="1" y1="7" x2="13" y2="7"/></svg>
              </div>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke={C.muted} strokeWidth="1.5" strokeLinecap="round" style={{ transition:"transform 0.15s",transform:showSignOut?"rotate(180deg)":"rotate(0deg)" }}><path d="M2 4l4 4 4-4"/></svg>
            </div>
            {showSignOut && (
              <div style={{ position:"absolute",top:"calc(100% + 6px)",right:0,background:"#ffffff",border:`1px solid ${C.border}`,borderRadius:10,boxShadow:"0 8px 24px rgba(0,0,0,0.12)",minWidth:160,zIndex:100,overflow:"hidden" }}>
                <div style={{ padding:"10px 14px 6px",borderBottom:`1px solid ${C.border}` }}>
                  <div style={{ fontSize:11,fontWeight:600,color:C.text }}>{MOCK_STAFF.name}</div>
                  <div style={{ fontSize:10,color:C.muted }}>{MOCK_STAFF.role}</div>
                </div>
                <div style={{ padding:"6px" }}>
                  <button onClick={onLogout} style={{ width:"100%",padding:"8px 10px",borderRadius:7,border:"none",background:"transparent",color:"#e53e3e",fontSize:12,fontWeight:500,cursor:"pointer",display:"flex",alignItems:"center",gap:7,textAlign:"left" }}>
                    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M6 2H3a1 1 0 00-1 1v10a1 1 0 001 1h3"/><path d="M11 11l3-3-3-3"/><path d="M14 8H6"/></svg>
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        <div style={{ flex:1,overflowY:"auto",padding:"28px 32px",background:C.bg }}>
          <div style={{ fontSize:24,fontWeight:800,color:C.text,marginBottom:4 }}>{titles[tab]}</div>
          <div style={{ fontSize:12.5,color:C.muted,marginBottom:24 }}>{subs[tab]}</div>
          {renderContent()}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════
   APP ROOT
   ═══════════════════════════════ */
export default function App() {
  const [view,setView]=useState("public");
  const [section,setSection]=useState("home");
  const [role,setRole]=useState("director");

  const scroll = (id) => {
    setSection(id);
    setTimeout(()=>document.getElementById(id)?.scrollIntoView({ behavior:"smooth" }),50);
  };

  if(view==="login")     return <LoginPage onLogin={(r)=>{ setRole(r); setView("dashboard"); }} onBack={()=>setView("public")} />;
  if(view==="dashboard") return role==="paramedic"
    ? <ParamedicShell onLogout={()=>setView("public")} />
    : <DashboardShell onLogout={()=>setView("public")} />;

  return (
    <div style={{ background:C.bg,minHeight:"100vh",fontFamily:"'Inter','Segoe UI',sans-serif",color:C.text }}>
      <PublicNav active={section} onNav={scroll} onLoginClick={()=>setView("login")} />
      <div style={{ maxWidth:960,margin:"0 auto",padding:"0 32px" }}>
        <section id="home" style={{ paddingTop:40 }}>
          <Hero /><StatsBar /><ServicesGrid /><WhyUs /><CtaStrip />
        </section>
        <section id="about" style={{ paddingTop:20 }}>
          <div style={{ fontSize:26,fontWeight:800,color:C.text,marginBottom:4 }}>About Us</div>
          <div style={{ fontSize:12.5,color:C.muted,marginBottom:24 }}>Our mission, values, and what drives us</div>
          <AboutPage />
        </section>
        <section id="contact" style={{ paddingTop:20,paddingBottom:60 }}>
          <div style={{ fontSize:26,fontWeight:800,color:C.text,marginBottom:4 }}>Contact Us</div>
          <div style={{ fontSize:12.5,color:C.muted,marginBottom:24 }}>Get in touch with our team — we're here to help</div>
          <ContactPage />
        </section>
      </div>
    </div>
  );
}
