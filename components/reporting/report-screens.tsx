import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, Clock3, FileText, Grid2X2, HeartHandshake, ImagePlus, List, LockKeyhole, MapPin, Package, Plus, Search, ShieldCheck, Upload, Users, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/src/auth/AuthContext'
import { apiRequest, apiAssetUrl } from '@/src/lib/api'
import { useApiData, reportLocations, reportStatuses, type Report, type Category, type ReportPage } from '@/src/lib/reports'

const dateLabel = (date: string) => new Date(date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
function PageTitle({ title, desc, action, eyebrow = 'COMMUNITY' }: { title: string; desc: string; action?: ReactNode; eyebrow?: string }) {
  return <div className="page-title-row"><div><div className="eyebrow"><span/>{eyebrow}</div><h1>{title}</h1><p>{desc}</p></div>{action}</div>
}
function RequestState({ loading, error, retry }: { loading?: boolean; error?: string; retry?: () => void }) {
  if (loading) return <div className="empty-state" role="status">Loading reports…</div>
  if (error) return <div className="empty-state"><p role="alert">{error}</p>{retry && <Button className="outline-button" onClick={retry}>Try again</Button>}</div>
  return null
}
function Photo({ item, className }: { item: Report; className?: string }) {
  return item.images[0] ? <img className={className} src={apiAssetUrl(item.images[0].url)} alt={item.title}/> : <div className={`report-image-placeholder ${className || ''}`} aria-label="No image uploaded"><Package size={32}/></div>
}
function StatusBadge({ status }: { status: string }) {
  return <span className={`status-badge ${status === 'Recovered' ? 'status-recovered' : status === 'Matched' ? 'status-match' : 'status-active'}`}>{status}</span>
}
function Pagination({ data, page, setPage }: { data: ReportPage; page: number; setPage: (value: number) => void }) {
  return <div className="pagination"><span>{data.total ? `Showing ${(page - 1) * data.limit + 1}–${Math.min(page * data.limit, data.total)} of ${data.total}` : 'No reports'}</span><div><button aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16}/></button><button className="page-selected" aria-label="Current page">{page}</button><button aria-label="Next page" disabled={page >= data.pages} onClick={() => setPage(page + 1)}><ChevronRight size={16}/></button></div></div>
}

export function BrowseItems() { return <ReportList scope="browse"/> }
export function Reports() { return <ReportList scope="mine"/> }
export function AdminReports() { return <ReportList scope="admin"/> }

function ReportList({ scope }: { scope: 'browse' | 'mine' | 'admin' }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [reportType, setReportType] = useState('')
  const [status, setStatus] = useState('')
  const [location, setLocation] = useState('')
  const [moderation, setModeration] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [layout, setLayout] = useState('grid')
  const [revision, setRevision] = useState(0)
  const categories = useApiData<{ categories: Category[] }>('/categories', revision)
  useEffect(() => { const timer = setTimeout(() => { setSearch(q.trim()); setPage(1) }, 300); return () => clearTimeout(timer) }, [q])
  const params = new URLSearchParams({ page: String(page), limit: '12', sort })
  for (const [key, value] of Object.entries({ q: search, categoryId, reportType, status, location, moderationStatus: moderation })) if (value) params.set(key, value)
  const result = useApiData<ReportPage>(`/items${scope === 'browse' ? '' : `/${scope}`}?${params}`, revision)
  const change = (setter: (value: string) => void, value: string) => { setter(value); setPage(1) }
  const title = scope === 'browse' ? 'Browse items' : scope === 'mine' ? 'My reports' : 'Report management'
  return <>
    <PageTitle title={title} desc={scope === 'browse' ? 'Explore reports from around campus and find what you’re looking for.' : 'Manage reports and track what happens next.'} action={<Button className="primary-button" onClick={() => navigate('/report')}><Plus size={16}/> Create a report</Button>}/>
    <div className="browse-toolbar"><div className="browse-tabs">{['', 'Lost', 'Found'].map(type => <button key={type} className={reportType === type ? 'tab-active' : ''} onClick={() => change(setReportType, type)}>{type ? `${type} items` : 'All items'}</button>)}</div>
      <div className="browse-actions"><label className="browse-search"><Search size={16}/><input value={q} maxLength={100} onChange={event => setQ(event.target.value)} placeholder="Search items…" aria-label="Search reports"/></label>
        <select aria-label="Filter by category" value={categoryId} onChange={event => change(setCategoryId, event.target.value)}><option value="">All categories</option>{categories.data?.categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select>
        <select aria-label="Filter by status" value={status} onChange={event => change(setStatus, event.target.value)}><option value="">All statuses</option>{reportStatuses.filter(status => scope !== 'browse' || status !== 'Archived').map(status => <option key={status}>{status}</option>)}</select>
        <select aria-label="Filter by location" value={location} onChange={event => change(setLocation, event.target.value)}><option value="">All locations</option>{reportLocations.map(location => <option key={location}>{location}</option>)}</select>
        {scope === 'admin' && <select aria-label="Filter by moderation" value={moderation} onChange={event => change(setModeration, event.target.value)}><option value="">All moderation states</option>{['Visible', 'Flagged', 'Hidden'].map(state => <option key={state}>{state}</option>)}</select>}
        {scope === 'browse' && <div className="view-toggle"><button aria-label="Grid view" className={layout === 'grid' ? 'active-view' : ''} onClick={() => setLayout('grid')}><Grid2X2 size={15}/></button><button aria-label="List view" className={layout === 'list' ? 'active-view' : ''} onClick={() => setLayout('list')}><List size={16}/></button></div>}
      </div>
    </div>
    <div className="results-line"><span>{result.data?.total ?? 0} reports</span><select aria-label="Sort reports" value={sort} onChange={event => change(setSort, event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div>
    <RequestState loading={result.loading} error={result.error || categories.error} retry={() => setRevision(value => value + 1)}/>
    {result.data && !result.error && <>
      {!result.data.items.length ? <div className="empty-state"><Search size={24}/><h3>No items found</h3><p>Try another search, or create your first report.</p></div> : scope === 'browse' ?
        <div className={layout === 'grid' ? 'browse-grid' : 'browse-list'}>{result.data.items.map(item => <article key={item.id} className="item-card" tabIndex={0} onClick={() => navigate(`/items/${item.id}`)} onKeyDown={event => { if (event.key === 'Enter') navigate(`/items/${item.id}`) }}><div className="item-image-wrap"><Photo item={item}/><span className={`item-type-badge ${item.reportType === 'Lost' ? 'lost-badge' : 'found-badge'}`}>{item.reportType}</span><button className="item-card-arrow" aria-label={`View ${item.title}`}><ArrowUpRight size={15}/></button></div><div className="item-card-content"><div className="item-card-meta"><span>{item.category.name}</span><span>{dateLabel(item.createdAt)}</span></div><h3>{item.title}</h3><div className="item-location"><MapPin size={13}/>{item.location.name}</div><StatusBadge status={item.status}/></div></article>)}</div> :
        <div className="reports-table-wrap"><table className="reports-table"><thead><tr><th>ITEM</th><th>TYPE</th><th>LOCATION</th><th>DATE REPORTED</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{result.data.items.map(item => <tr key={item.id}><td><div className="table-item"><Photo item={item}/><span><b>{item.title}</b><small>{item.referenceCode}</small>{scope === 'admin' && <small>{item.reporter.name} · {item.moderationStatus}</small>}</span></div></td><td>{item.reportType}</td><td>{item.location.name}</td><td>{dateLabel(item.createdAt)}</td><td><StatusBadge status={item.status}/></td><td><button className="text-link" onClick={() => navigate(`/items/${item.id}`)}>Manage <ArrowRight size={14}/></button></td></tr>)}</tbody></table></div>}
      <Pagination data={result.data} page={page} setPage={setPage}/>
    </>}
  </>
}

export function ItemDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [revision, setRevision] = useState(0)
  const result = useApiData<{ item: Report }>(`/items/${id}`, revision)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [photo, setPhoto] = useState(0)
  const [status, setStatus] = useState('Active')
  const [moderation, setModeration] = useState('Visible')
  const [reason, setReason] = useState('')
  const item = result.data?.item
  useEffect(() => { if (item) { setStatus(item.status); setModeration(item.moderationStatus || 'Visible'); setReason(item.moderationReason || ''); setPhoto(0) } }, [item])
  async function saveStatus(event: FormEvent) {
    event.preventDefault(); if (!item || busy) return
    setBusy(true); setError(''); setMessage('')
    const body: Record<string, string> = {}
    if (status !== item.status) body.status = status
    if (user?.role === 'Admin' && (moderation !== item.moderationStatus || reason !== (item.moderationReason || ''))) Object.assign(body, { moderationStatus: moderation, moderationReason: reason })
    try {
      if (Object.keys(body).length) await apiRequest(`/items/${item.id}/status`, { method: 'PATCH', body: JSON.stringify(body) })
      setMessage('Report status saved.'); setRevision(value => value + 1)
    } catch (error) { setError(error instanceof Error ? error.message : 'Unable to save status.') }
    finally { setBusy(false) }
  }
  async function deleteReport() {
    if (!item || busy || !window.confirm('Delete this report? It will be removed from listings and its images will be deleted.')) return
    setBusy(true); setError('')
    try { await apiRequest(`/items/${item.id}`, { method: 'DELETE', body: '{}' }); navigate(user?.role === 'Admin' ? '/admin/reports' : '/reports') }
    catch (error) { setError(error instanceof Error ? error.message : 'Unable to delete report.'); setBusy(false) }
  }
  return <><button className="back-link" onClick={() => navigate('/items')}><ArrowLeft size={15}/> Back to browse</button><RequestState loading={result.loading} error={result.error} retry={() => setRevision(value => value + 1)}/>
    {item && <><div className="item-detail-layout"><section className="detail-gallery">{item.images.length ? <img src={apiAssetUrl(item.images[photo]?.url || item.images[0].url)} alt={item.title}/> : <Photo item={item}/>}<div>{item.images.map((image, index) => <button className="report-thumbnail" key={image.key} onClick={() => setPhoto(index)} aria-label={`View image ${index + 1}`}><img src={apiAssetUrl(image.url)} alt={`${item.title}, image ${index + 1}`}/></button>)}</div></section>
      <section className="detail-copy"><span className={`item-type-badge ${item.reportType === 'Lost' ? 'lost-badge' : 'found-badge'}`}>{item.reportType} item</span><div className="eyebrow detail-eyebrow">{item.category.name}</div><h1>{item.title}</h1><p className="detail-desc">{item.description}</p><StatusBadge status={item.status}/><div className="detail-facts"><span><MapPin size={16}/><span><small>LOCATION</small><b>{item.location.name}</b><small>{item.location.area} {item.location.details}</small></span></span><span><Clock3 size={16}/><span><small>{item.reportType === 'Lost' ? 'LAST SEEN' : 'FOUND ON'}</small><b>{dateLabel(item.occurredAt)}</b></span></span></div><p>{[item.brand, item.color].filter(Boolean).join(' · ')}</p><div className="reporter-row"><span className="avatar avatar-teal">{item.reporter.name.slice(0, 2).toUpperCase()}</span><span><b>Reported by {item.reporter.name}</b><small>{dateLabel(item.createdAt)}</small></span></div>
        <div className="detail-secondary"><button className="outline-button" onClick={async () => { try { await navigator.clipboard.writeText(window.location.href); setMessage('Link copied.') } catch { setError('Copy the page address from your browser to share this report.') } }}>Share <ArrowUpRight size={15}/></button>{item.canManage && <Button className="primary-button" onClick={() => navigate(`/items/${item.id}/edit`)}>Edit report</Button>}</div>
        {!item.canManage && <div className="detail-privacy"><ShieldCheck size={15}/><span>Private ownership details are not displayed. Ownership claims are not available yet.</span></div>}
      </section></div>
      {item.canManage && <section className="panel settings-panel report-management"><h2>Manage report</h2><form onSubmit={saveStatus} className="form-grid"><label>Report status<select aria-label="Report status" value={status} disabled={busy} onChange={event => setStatus(event.target.value)}>{reportStatuses.filter(value => user?.role === 'Admin' || ['Active', 'Recovered', 'Closed', item.status].includes(value)).map(value => <option key={value}>{value}</option>)}</select></label>{user?.role === 'Admin' && <><label>Moderation<select aria-label="Moderation" value={moderation} disabled={busy} onChange={event => setModeration(event.target.value)}>{['Visible', 'Flagged', 'Hidden'].map(value => <option key={value}>{value}</option>)}</select></label><label className="span-two">Moderation reason<textarea value={reason} maxLength={1000} disabled={busy} onChange={event => setReason(event.target.value)}/></label></>}<div className="form-actions span-two"><button className="text-link danger-link" type="button" disabled={busy} onClick={deleteReport}>Delete report</button><Button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save status'}</Button></div></form>
        {item.privateDetails && <details><summary>Private verification details</summary><dl>{Object.entries(item.privateDetails).filter(([, value]) => value).map(([key, value]) => <div key={key}><dt>{key.replace(/[A-Z]/g, value => ` ${value.toLowerCase()}`)}</dt><dd>{value}</dd></div>)}</dl></details>}
      </section>}
    </>}{error && <p role="alert" className="danger-link">{error}</p>}{message && <p role="status">{message}</p>}</>
}

export function ReportForm({ type }: { type?: 'Lost' | 'Found' }) {
  const { id } = useParams()
  const navigate = useNavigate()
  if (id) return <EditReport id={id}/>
  if (type) return <ReportWizard type={type}/>
  return <>
    <PageTitle title="Create a report" desc="Did you lose something or find an item? Choose a report type to get started."/>
    <div className="report-type-options">
      <section className="panel report-type-option"><Search size={28}/><h2>I lost something</h2><p>Describe your missing item and where you last saw it.</p><Button className="primary-button" onClick={() => navigate('/report/lost')}>Report a lost item <ArrowRight size={16}/></Button></section>
      <section className="panel report-type-option"><Package size={28}/><h2>I found something</h2><p>Share what you found and where, so its owner can find it.</p><Button className="primary-button" onClick={() => navigate('/report/found')}>Report a found item <ArrowRight size={16}/></Button></section>
    </div>
  </>
}
function EditReport({ id }: { id: string }) {
  const [revision, setRevision] = useState(0)
  const result = useApiData<{ item: Report }>(`/items/${id}`, revision)
  if (result.loading || result.error) return <RequestState loading={result.loading} error={result.error} retry={() => setRevision(value => value + 1)}/>
  if (!result.data?.item.canManage) return <p role="alert">You do not have permission to edit this report.</p>
  return <ReportWizard type={result.data.item.reportType} existing={result.data.item}/>
}
function ReportWizard({ type, existing }: { type: 'Lost' | 'Found'; existing?: Report }) {
  const navigate = useNavigate()
  const [revision, setRevision] = useState(0)
  const categories = useApiData<{ categories: Category[] }>('/categories', revision)
  const [step, setStep] = useState(1)
  const [title, setTitle] = useState(existing?.title || '')
  const [description, setDescription] = useState(existing?.description || '')
  const [categoryId, setCategoryId] = useState(existing?.category.id || '')
  const [brand, setBrand] = useState(existing?.brand || '')
  const [color, setColor] = useState(existing?.color || '')
  const [location, setLocation] = useState(existing?.location.name || '')
  const [area, setArea] = useState(existing?.location.area || '')
  const [locationDetails, setLocationDetails] = useState(existing?.location.details || '')
  const localDate = existing ? new Date(new Date(existing.occurredAt).getTime() - new Date(existing.occurredAt).getTimezoneOffset() * 60000).toISOString() : ''
  const [date, setDate] = useState(localDate.slice(0, 10))
  const [time, setTime] = useState(localDate.slice(11, 16) || '12:00')
  const [privateDetails, setPrivateDetails] = useState({ characteristics: existing?.privateDetails?.characteristics || '', serialNumber: existing?.privateDetails?.serialNumber || '', verificationQuestion: existing?.privateDetails?.verificationQuestion || '', verificationAnswer: existing?.privateDetails?.verificationAnswer || '' })
  const [files, setFiles] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [retained, setRetained] = useState(existing?.images || [])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const steps = ['Item details', 'Where & when', 'Photos', 'Private details', 'Review']
  useEffect(() => { const urls = files.map(file => URL.createObjectURL(file)); setPreviews(urls); return () => urls.forEach(url => URL.revokeObjectURL(url)) }, [files])
  function addFiles(incoming: File[]) {
    setError('')
    if (incoming.length + files.length + retained.length > 6) return setError('Choose at most six images.')
    if (incoming.some(file => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024 || !file.size)) return setError('Choose JPG, PNG, or WEBP images up to 10 MB each.')
    setFiles(previous => [...previous, ...incoming])
  }
  function checkStep() {
    if (step === 1 && (title.trim().length < 3 || description.trim().length < 10 || !categoryId)) return 'Enter a title (3+ characters), description (10+ characters), and category.'
    if (step === 2 && (!location || !date || !Number.isFinite(new Date(`${date}T${time || '00:00'}`).getTime()) || new Date(`${date}T${time || '00:00'}`).getTime() > Date.now())) return 'Choose a location and a valid lost/found date and time in the past.'
    return ''
  }
  async function next(event: FormEvent) {
    event.preventDefault(); if (busy) return
    const validation = checkStep(); setError(validation); if (validation) return
    if (step < 5) { setStep(step + 1); return }
    setBusy(true)
    const body = new FormData()
    body.append('data', JSON.stringify({ title, description, categoryId, brand, color, location: { name: location, campus: existing?.location.campus || 'Campus', area, details: locationDetails }, occurredAt: new Date(`${date}T${time || '00:00'}`).toISOString(), privateDetails, ...(existing ? { retainImageKeys: retained.map(image => image.key) } : { reportType: type }) }))
    files.forEach(file => body.append('images', file))
    try { const result = await apiRequest<{ item: Report }>(existing ? `/items/${existing.id}` : '/items', { method: existing ? 'PATCH' : 'POST', body }); navigate(`/items/${result.item.id}`) }
    catch (error) { setError(error instanceof Error ? error.message : 'Unable to save report.') }
    finally { setBusy(false) }
  }
  if (categories.loading || categories.error) return <RequestState loading={categories.loading} error={categories.error} retry={() => setRevision(value => value + 1)}/>
  const category = categories.data?.categories.find(category => category.id === categoryId)
  return <><button className="back-link" onClick={() => navigate(existing ? `/items/${existing.id}` : '/reports')} disabled={busy}><ArrowLeft size={15}/> Back to reports</button><div className="report-form-heading"><div className={`report-form-icon ${type === 'Found' ? 'found-form-icon' : ''}`}><Package size={19}/></div><div><div className="eyebrow"><span/> {existing ? 'UPDATE YOUR REPORT' : type === 'Found' ? 'HELP AN ITEM FIND ITS OWNER' : 'LET’S GET IT BACK'}</div><h1>{existing ? 'Edit your report' : `Report a ${type.toLowerCase()} item`}</h1><p>A few details can help reunite your campus community.</p></div></div>
    <div className="form-stepper">{steps.map((label, index) => <div className={`stepper-step ${step === index + 1 ? 'step-current' : ''} ${step > index + 1 ? 'step-complete' : ''}`} key={label}><span>{step > index + 1 ? <Check size={13}/> : index + 1}</span><b>{label}</b>{index < steps.length - 1 && <i/>}</div>)}</div>
    <div className="report-form-layout"><form className="panel report-form-panel" onSubmit={next} aria-busy={busy}><div className="form-panel-heading"><div><span>STEP {step} OF 5</span><h2>{steps[step - 1]}</h2><p>{step === 4 ? 'These details are private and help verify ownership.' : step === 5 ? 'Check your details before saving.' : 'Add accurate details to help your campus community.'}</p></div></div>
      {!categories.data?.categories.length && <p role="alert">No active categories are available. Ask an administrator to enable a category, then retry. <button type="button" className="outline-button" onClick={() => setRevision(value => value + 1)}>Retry categories</button></p>}
      {step === 1 && <div className="form-grid"><label>What is the item?<input value={title} onChange={event => setTitle(event.target.value)} required minLength={3} maxLength={160} placeholder="e.g. Navy blue backpack"/></label><label>Category<select aria-label="Category" value={categoryId} required onChange={event => setCategoryId(event.target.value)}><option value="" disabled>Select a category</option>{existing && !category && <option value={existing.category.id} disabled>{existing.category.name} (inactive — choose another)</option>}{categories.data?.categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label>Brand<input value={brand} maxLength={100} onChange={event => setBrand(event.target.value)} placeholder="e.g. Nike, Apple, Samsung"/></label><label>Color<input value={color} maxLength={80} onChange={event => setColor(event.target.value)} placeholder="Main color"/></label><label className="span-two">Describe the item<textarea value={description} onChange={event => setDescription(event.target.value)} required minLength={10} maxLength={5000} placeholder="What does it look like? Include details someone might recognize."/></label></div>}
      {step === 2 && <div className="form-grid"><label>Where was it {type === 'Found' ? 'found' : 'last seen'}?<select aria-label={`Where was it ${type === 'Found' ? 'found' : 'last seen'}?`} value={location} required onChange={event => setLocation(event.target.value)}><option value="" disabled>Choose a campus location</option>{location && !reportLocations.includes(location) && <option>{location}</option>}{reportLocations.map(location => <option key={location}>{location}</option>)}</select></label><label>Building or area<input value={area} maxLength={160} onChange={event => setArea(event.target.value)} placeholder="Optional details"/></label><label>Date<input type="date" value={date} required onChange={event => setDate(event.target.value)}/></label><label>Approximate time<input type="time" value={time} onChange={event => setTime(event.target.value)}/></label><label className="span-two">Location details<textarea value={locationDetails} maxLength={1000} onChange={event => setLocationDetails(event.target.value)}/></label><div className="map-placeholder span-two"><MapPin size={20}/><b>{location || 'Campus'}</b><small>{area || 'Choose a campus location above'}</small><div className="map-streets"/></div></div>}
      {step === 3 && <div className="upload-zone" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); addFiles(Array.from(event.dataTransfer.files)) }}><div className="upload-icon"><Upload size={19}/></div><h3>Drop photos here, or <button type="button" onClick={() => fileInput.current?.click()}>browse files</button></h3><p>PNG, JPG, or WEBP · up to 10 MB each · six images maximum</p><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple aria-label="Report images" className="report-file-input" onChange={event => { addFiles(Array.from(event.target.files || [])); event.target.value = '' }}/><div className="upload-preview">{retained.map(image => <span key={image.key}><img src={apiAssetUrl(image.url)} alt={image.name}/><button type="button" aria-label={`Remove ${image.name}`} onClick={() => setRetained(images => images.filter(other => other.key !== image.key))}><X size={14}/></button></span>)}{previews.map((url, index) => <span key={url}><img src={url} alt={files[index]?.name}/><button type="button" aria-label={`Remove ${files[index]?.name}`} onClick={() => setFiles(files => files.filter((_, position) => position !== index))}><X size={14}/></button></span>)}</div><button type="button" className="outline-button" onClick={() => fileInput.current?.click()}><ImagePlus size={16}/> Add photos</button><p>Photos are uploaded when you submit the report.</p></div>}
      {step === 4 && <><div className="private-note"><LockKeyhole size={17}/><span><b>These details are never shown publicly.</b><small>Only you and authorized administrators can view them.</small></span></div><div className="form-grid private-fields">{(['characteristics', 'serialNumber', 'verificationQuestion', 'verificationAnswer'] as const).map(key => <label key={key}>{({ characteristics: 'Unique characteristics', serialNumber: 'Serial number or identifying mark', verificationQuestion: 'Private verification question', verificationAnswer: 'Private verification answer' })[key]}<textarea value={privateDetails[key]} maxLength={{ characteristics: 2000, serialNumber: 200, verificationQuestion: 500, verificationAnswer: 1000 }[key]} onChange={event => setPrivateDetails(details => ({ ...details, [key]: event.target.value }))}/></label>)}</div></>}
      {step === 5 && <div className="review-preview">{retained[0] || previews[0] ? <img src={retained[0] ? apiAssetUrl(retained[0].url) : previews[0]} alt={title}/> : <Package size={48}/>}<div><span className={`item-type-badge ${type === 'Lost' ? 'lost-badge' : 'found-badge'}`}>{type} item</span><h3>{title}</h3><p>{description}</p><p>{category?.name} · {color}</p><p><MapPin size={14}/>{location}</p><p>{date} {time} · {retained.length + files.length} photos</p><small>Your private identifying details are hidden from public view.</small></div></div>}
      {error && <p role="alert" className="report-error danger-link">{error}</p>}<div className="form-actions">{step > 1 && <button type="button" className="outline-button" disabled={busy} onClick={() => { setStep(step - 1); setError('') }}><ArrowLeft size={14}/> Back</button>}<span className="form-save"><LockKeyhole size={13}/> Saved when you submit</span><Button type="submit" className="primary-button" disabled={busy || !categories.data?.categories.length}>{busy ? 'Saving report…' : step === 5 ? existing ? 'Save report' : 'Submit report' : 'Continue'}<ArrowRight size={14}/></Button></div>
    </form><aside className="form-side"><div className="form-side-card"><span className="side-card-icon"><ShieldCheck size={17}/></span><h3>Your privacy matters</h3><p>Private verification answers are never shown on public reports.</p><div><Check size={13}/> Private by design</div></div></aside></div></>
}

type Stats = { totalUsers: number; total: number; lost: number; found: number; recovered: number; flagged: number; categories: { name: string; count: number }[] }
export function AdminDashboard() {
  const navigate = useNavigate()
  const [revision, setRevision] = useState(0)
  const result = useApiData<Stats>('/items/stats', revision)
  const stats = result.data
  return <><PageTitle title="Campus overview" eyebrow="ADMINISTRATION" desc="A clear picture of campus reports and recoveries." action={<Button className="primary-button" onClick={() => navigate('/admin/reports')}>Manage reports <ArrowRight size={15}/></Button>}/><RequestState loading={result.loading} error={result.error} retry={() => setRevision(value => value + 1)}/>{stats && <><div className="admin-metric-grid">{[{ label: 'Total users', value: stats.totalUsers, Icon: Users }, { label: 'Total reports', value: stats.total, Icon: FileText }, { label: 'Flagged reports', value: stats.flagged, Icon: ShieldCheck }, { label: 'Recovered items', value: stats.recovered, Icon: HeartHandshake }].map(({ label, value, Icon }) => <section key={label} className="panel report-stat"><Icon size={20}/><p>{label}</p><h2>{value}</h2></section>)}</div><div className="admin-grid"><section className="panel report-stat"><h3>Reports by type</h3><div className="category-legend"><span>Lost reports<b>{stats.lost}</b></span><span>Found reports<b>{stats.found}</b></span></div><button className="panel-link" onClick={() => navigate('/admin/reports')}>View all reports <ArrowRight size={14}/></button></section><section className="panel category-panel"><div className="panel-heading"><div><h3>Items by category</h3><p>Current database records</p></div></div><div className="category-legend">{stats.categories.length ? stats.categories.map(category => <span key={category.name}>{category.name}<b>{category.count}</b></span>) : <p>No reports yet.</p>}</div></section></div></>}</>
}
