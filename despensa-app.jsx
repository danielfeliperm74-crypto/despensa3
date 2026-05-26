import { useState, useMemo, useEffect } from "react";
import { initializeApp } from "firebase/app";
import { getFirestore, collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, setDoc } from "firebase/firestore";

// ─── REEMPLAZA ESTOS VALORES con los de tu proyecto Firebase ───
const firebaseConfig = {
  apiKey:            "TU_API_KEY",
  authDomain:        "TU_PROJECT_ID.firebaseapp.com",
  projectId:         "TU_PROJECT_ID",
  storageBucket:     "TU_PROJECT_ID.appspot.com",
  messagingSenderId: "TU_SENDER_ID",
  appId:             "TU_APP_ID",
};
// ──────────────────────────────────────────────────────────────

const app = initializeApp(firebaseConfig);
const db  = getFirestore(app);

const CATEGORIES = ["Granos","Lácteos","Carnes","Verduras","Frutas","Condimentos","Bebidas","Snacks","Otros"];
const UNITS      = ["kg","g","L","ml","paq","lata","pote","unidad","docena"];
const EMOJIS     = ["🌾","🥛","🍖","🥦","🍎","🫒","🧃","🍪","🫙","🥚","🧀","🍅","🥕","🧅","🧄","🫘","🌽","🍞"];

const EMPTY_FORM = { name:"", quantity:1, unit:"paq", category:"Otros", expiryDate:"", emoji:"🫙" };

function daysUntilExpiry(dateStr) {
  const today = new Date(); today.setHours(0,0,0,0);
  return Math.ceil((new Date(dateStr) - today) / 86400000);
}

function ExpiryBadge({ days }) {
  if (days < 0)  return <span style={S.badge.expired}>Vencido</span>;
  if (days === 0) return <span style={S.badge.today}>Hoy vence</span>;
  if (days <= 3) return <span style={S.badge.critical}>{days}d</span>;
  if (days <= 7) return <span style={S.badge.warning}>{days}d</span>;
  return <span style={S.badge.ok}>{days}d</span>;
}

export default function DespensaApp() {
  const [products, setProducts] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [syncing,  setSyncing]  = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId,setEditingId]= useState(null);
  const [filter,   setFilter]   = useState("Todos");
  const [sortBy,   setSortBy]   = useState("expiry");
  const [search,   setSearch]   = useState("");
  const [form,     setForm]     = useState(EMPTY_FORM);

  // ── Escucha cambios en tiempo real desde Firestore ──
  useEffect(() => {
    const unsub = onSnapshot(collection(db, "products"), snapshot => {
      setProducts(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, err => {
      console.error(err);
      setLoading(false);
    });
    return unsub;
  }, []);

  const categories = ["Todos", ...CATEGORIES];

  const sorted = useMemo(() => {
    const q = search.toLowerCase().trim();
    let list = products
      .filter(p => filter === "Todos" || p.category === filter)
      .filter(p => !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
    if (sortBy === "expiry")    list = [...list].sort((a,b) => new Date(a.expiryDate)-new Date(b.expiryDate));
    if (sortBy === "name")      list = [...list].sort((a,b) => a.name.localeCompare(b.name));
    if (sortBy === "category")  list = [...list].sort((a,b) => a.category.localeCompare(b.category));
    return list;
  }, [products, filter, sortBy, search]);

  const alerts = useMemo(() => products.filter(p => daysUntilExpiry(p.expiryDate) <= 7), [products]);

  const resetForm = () => { setForm(EMPTY_FORM); setEditingId(null); setShowForm(false); };

  const handleSubmit = async () => {
    if (!form.name || !form.expiryDate) return;
    setSyncing(true);
    try {
      if (editingId) {
        await updateDoc(doc(db, "products", editingId), { ...form });
      } else {
        await addDoc(collection(db, "products"), { ...form });
      }
      resetForm();
    } catch(e) { alert("Error al guardar: " + e.message); }
    setSyncing(false);
  };

  const handleEdit = (p) => {
    setForm({ name:p.name, quantity:p.quantity, unit:p.unit, category:p.category, expiryDate:p.expiryDate, emoji:p.emoji });
    setEditingId(p.id);
    setShowForm(true);
  };

  const handleDelete = async (id) => {
    if (!confirm("¿Eliminar este producto?")) return;
    await deleteDoc(doc(db, "products", id));
  };

  if (loading) return (
    <div style={S.loading}>
      <div style={S.loadingBox}>
        <div style={S.spinner} />
        <p style={S.loadingText}>Cargando despensa…</p>
      </div>
    </div>
  );

  return (
    <div style={S.root}>
      <div style={S.bg} />

      {/* Header */}
      <header style={S.header}>
        <div style={S.headerInner}>
          <div>
            <h1 style={S.title}>Mi Despensa</h1>
            <p style={S.subtitle}>
              {products.length} productos · {alerts.length} alertas
              {syncing && <span style={S.syncDot}> · guardando…</span>}
            </p>
          </div>
          <button style={S.addBtn} onClick={() => { setShowForm(!showForm); setEditingId(null); setForm(EMPTY_FORM); }}>
            {showForm ? "✕ Cerrar" : "+ Añadir"}
          </button>
        </div>
      </header>

      <div style={S.main}>

        {/* Alerts banner */}
        {alerts.length > 0 && (
          <div style={S.alertBanner}>
            <span style={S.alertIcon}>⚠️</span>
            <div>
              <strong style={S.alertTitle}>Próximos a vencer</strong>
              <div style={S.alertList}>
                {alerts.map(p => (
                  <span key={p.id} style={S.alertChip}>
                    {p.emoji} {p.name} — <ExpiryBadge days={daysUntilExpiry(p.expiryDate)} />
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Form */}
        {showForm && (
          <div style={S.formCard}>
            <h2 style={S.formTitle}>{editingId ? "Editar producto" : "Nuevo producto"}</h2>
            <div style={S.formGrid}>
              <div style={S.formField}>
                <label style={S.label}>Emoji</label>
                <select style={S.input} value={form.emoji} onChange={e => setForm(f=>({...f,emoji:e.target.value}))}>
                  {EMOJIS.map(e => <option key={e} value={e}>{e}</option>)}
                </select>
              </div>
              <div style={{...S.formField, gridColumn:"span 2"}}>
                <label style={S.label}>Nombre *</label>
                <input style={S.input} placeholder="Ej: Arroz" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} />
              </div>
              <div style={S.formField}>
                <label style={S.label}>Cantidad</label>
                <input style={S.input} type="number" min="0" step="0.1" value={form.quantity} onChange={e=>setForm(f=>({...f,quantity:parseFloat(e.target.value)||0}))} />
              </div>
              <div style={S.formField}>
                <label style={S.label}>Unidad</label>
                <select style={S.input} value={form.unit} onChange={e=>setForm(f=>({...f,unit:e.target.value}))}>
                  {UNITS.map(u=><option key={u} value={u}>{u}</option>)}
                </select>
              </div>
              <div style={S.formField}>
                <label style={S.label}>Categoría</label>
                <select style={S.input} value={form.category} onChange={e=>setForm(f=>({...f,category:e.target.value}))}>
                  {CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div style={S.formField}>
                <label style={S.label}>Vence *</label>
                <input style={S.input} type="date" value={form.expiryDate} onChange={e=>setForm(f=>({...f,expiryDate:e.target.value}))} />
              </div>
            </div>
            <button style={{...S.saveBtn, opacity: syncing ? 0.6 : 1}} onClick={handleSubmit} disabled={syncing}>
              {syncing ? "Guardando…" : editingId ? "Guardar cambios" : "Añadir producto"}
            </button>
          </div>
        )}

        {/* Search */}
        <div style={S.searchWrap}>
          <span style={S.searchIcon}>🔍</span>
          <input style={S.searchInput} placeholder="Buscar producto o categoría…"
            value={search} onChange={e=>setSearch(e.target.value)} />
          {search && <button style={S.searchClear} onClick={()=>setSearch("")}>✕</button>}
        </div>

        {/* Filters */}
        <div style={S.controls}>
          <div style={S.filterRow}>
            {categories.map(c => (
              <button key={c} style={{...S.filterBtn, ...(filter===c?S.filterBtnActive:{})}} onClick={()=>setFilter(c)}>{c}</button>
            ))}
          </div>
          <select style={S.sortSelect} value={sortBy} onChange={e=>setSortBy(e.target.value)}>
            <option value="expiry">Ordenar: Vencimiento</option>
            <option value="name">Ordenar: Nombre</option>
            <option value="category">Ordenar: Categoría</option>
          </select>
        </div>

        {/* Grid */}
        <div style={S.grid}>
          {sorted.length === 0 && (
            <div style={S.empty}>{search ? `No se encontró "${search}"` : "No hay productos en esta categoría"}</div>
          )}
          {sorted.map(p => {
            const days = daysUntilExpiry(p.expiryDate);
            return (
              <div key={p.id} style={{...S.card, ...(days<=3?S.cardUrgent:{})}}>
                <div style={S.cardTop}>
                  <span style={S.productEmoji}>{p.emoji}</span>
                  <div style={S.cardActions}>
                    <button style={S.iconBtn} onClick={()=>handleEdit(p)}>✏️</button>
                    <button style={S.iconBtn} onClick={()=>handleDelete(p.id)}>🗑️</button>
                  </div>
                </div>
                <h3 style={S.productName}>{p.name}</h3>
                <p style={S.productCategory}>{p.category}</p>
                <div style={S.cardBottom}>
                  <span style={S.qty}>{p.quantity} {p.unit}</span>
                  <ExpiryBadge days={days} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const S = {
  root:        { minHeight:"100vh", fontFamily:"'Georgia','Times New Roman',serif", background:"#fdf6ec", position:"relative", overflowX:"hidden" },
  bg:          { position:"fixed", inset:0, zIndex:0, background:"radial-gradient(ellipse at 20% 10%,#f5e6c8 0%,transparent 60%),radial-gradient(ellipse at 80% 90%,#e8d5b0 0%,transparent 55%)", pointerEvents:"none" },
  loading:     { minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:"#fdf6ec" },
  loadingBox:  { display:"flex", flexDirection:"column", alignItems:"center", gap:16 },
  spinner:     { width:36, height:36, border:"3px solid #d4a96a", borderTopColor:"#3d2b1f", borderRadius:"50%", animation:"spin 0.8s linear infinite" },
  loadingText: { color:"#8c6a3f", fontSize:15, fontFamily:"Georgia,serif" },
  header:      { position:"sticky", top:0, zIndex:10, background:"rgba(253,246,236,0.92)", backdropFilter:"blur(12px)", borderBottom:"2px solid #d4a96a", padding:"0 24px" },
  headerInner: { maxWidth:860, margin:"0 auto", display:"flex", alignItems:"center", justifyContent:"space-between", padding:"16px 0" },
  title:       { margin:0, fontSize:28, fontWeight:700, color:"#3d2b1f", letterSpacing:"-0.5px", fontFamily:"'Georgia',serif" },
  subtitle:    { margin:"2px 0 0", fontSize:13, color:"#8c6a3f" },
  syncDot:     { color:"#c67c2a", fontStyle:"italic" },
  addBtn:      { background:"#3d2b1f", color:"#fdf6ec", border:"none", borderRadius:8, padding:"10px 20px", fontSize:14, fontFamily:"inherit", cursor:"pointer", fontWeight:600 },
  main:        { maxWidth:860, margin:"0 auto", padding:"24px 16px 48px", position:"relative", zIndex:1 },
  alertBanner: { background:"#fff8e8", border:"1.5px solid #e6b84a", borderRadius:12, padding:"14px 18px", display:"flex", gap:12, alignItems:"flex-start", marginBottom:20 },
  alertIcon:   { fontSize:20, flexShrink:0, marginTop:1 },
  alertTitle:  { display:"block", fontSize:14, color:"#7a5c1e", marginBottom:6 },
  alertList:   { display:"flex", flexWrap:"wrap", gap:8 },
  alertChip:   { background:"#fff", border:"1px solid #e6b84a", borderRadius:20, padding:"3px 10px", fontSize:13, color:"#3d2b1f", display:"flex", alignItems:"center", gap:4 },
  formCard:    { background:"#fff", border:"1.5px solid #d4a96a", borderRadius:14, padding:"20px 22px", marginBottom:20, boxShadow:"0 4px 20px rgba(61,43,31,0.07)" },
  formTitle:   { margin:"0 0 16px", fontSize:17, color:"#3d2b1f", fontFamily:"inherit" },
  formGrid:    { display:"grid", gridTemplateColumns:"80px 1fr 1fr", gap:12, marginBottom:16 },
  formField:   { display:"flex", flexDirection:"column", gap:4 },
  label:       { fontSize:12, color:"#8c6a3f", fontWeight:600, textTransform:"uppercase", letterSpacing:"0.5px" },
  input:       { border:"1.5px solid #d4a96a", borderRadius:7, padding:"8px 10px", fontSize:14, color:"#3d2b1f", background:"#fdf6ec", fontFamily:"inherit", outline:"none" },
  saveBtn:     { background:"#c67c2a", color:"#fff", border:"none", borderRadius:8, padding:"11px 24px", fontSize:14, fontFamily:"inherit", cursor:"pointer", fontWeight:600 },
  controls:    { display:"flex", gap:12, alignItems:"center", flexWrap:"wrap", marginBottom:18 },
  filterRow:   { display:"flex", gap:6, flexWrap:"wrap", flex:1 },
  filterBtn:   { background:"transparent", border:"1.5px solid #d4a96a", borderRadius:20, padding:"5px 13px", fontSize:13, color:"#8c6a3f", fontFamily:"inherit", cursor:"pointer", transition:"all 0.15s" },
  filterBtnActive: { background:"#3d2b1f", color:"#fdf6ec", borderColor:"#3d2b1f" },
  sortSelect:  { border:"1.5px solid #d4a96a", borderRadius:8, padding:"6px 10px", fontSize:13, color:"#3d2b1f", background:"#fdf6ec", fontFamily:"inherit", cursor:"pointer" },
  grid:        { display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))", gap:14 },
  empty:       { gridColumn:"1/-1", textAlign:"center", color:"#a07a4e", padding:"40px 0", fontSize:15 },
  card:        { background:"#fff", border:"1.5px solid #e0c89a", borderRadius:14, padding:16, display:"flex", flexDirection:"column", gap:4, boxShadow:"0 2px 12px rgba(61,43,31,0.05)" },
  cardUrgent:  { borderColor:"#e6834a", background:"#fff9f5", boxShadow:"0 2px 12px rgba(230,131,74,0.12)" },
  cardTop:     { display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:4 },
  productEmoji:{ fontSize:28, lineHeight:1 },
  cardActions: { display:"flex", gap:4 },
  iconBtn:     { background:"transparent", border:"none", cursor:"pointer", fontSize:14, padding:"2px 4px", borderRadius:4, opacity:0.6 },
  productName: { margin:0, fontSize:15, fontWeight:700, color:"#3d2b1f", fontFamily:"inherit" },
  productCategory: { margin:0, fontSize:12, color:"#a07a4e", textTransform:"uppercase", letterSpacing:"0.4px" },
  cardBottom:  { display:"flex", justifyContent:"space-between", alignItems:"center", marginTop:8 },
  qty:         { fontSize:14, fontWeight:600, color:"#5a3e28" },
  searchWrap:  { display:"flex", alignItems:"center", gap:8, background:"#fff", border:"1.5px solid #d4a96a", borderRadius:10, padding:"8px 14px", marginBottom:14, boxShadow:"0 2px 8px rgba(61,43,31,0.05)" },
  searchIcon:  { fontSize:15, opacity:0.6, flexShrink:0 },
  searchInput: { flex:1, border:"none", outline:"none", fontSize:14, color:"#3d2b1f", background:"transparent", fontFamily:"inherit" },
  searchClear: { background:"transparent", border:"none", cursor:"pointer", color:"#a07a4e", fontSize:13, padding:"0 2px", flexShrink:0 },
  badge: {
    expired:  { background:"#3d2b1f", color:"#fff", borderRadius:20, padding:"2px 8px", fontSize:11, fontWeight:700 },
    today:    { background:"#c62828", color:"#fff", borderRadius:20, padding:"2px 8px", fontSize:11, fontWeight:700 },
    critical: { background:"#e6834a", color:"#fff", borderRadius:20, padding:"2px 8px", fontSize:11, fontWeight:700 },
    warning:  { background:"#e6b84a", color:"#3d2b1f", borderRadius:20, padding:"2px 8px", fontSize:11, fontWeight:700 },
    ok:       { background:"#e8f5e9", color:"#2e7d32", borderRadius:20, padding:"2px 8px", fontSize:11, fontWeight:700 },
  },
};
