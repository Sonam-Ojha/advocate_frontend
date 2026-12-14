import { Download, FileJson, Link2, Upload } from 'lucide-react'
import type { TFunction } from 'i18next'
import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, Input, SegmentedControl, Select, SkeletonRows, TabPanel, Tabs, Textarea } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDate } from '@/features/practice/format'
import { ApiError } from '@/lib/api/client'
import { useAddActCatalogue, useAdminLibraryBenches, useImportLibrary, useStartLibraryRun } from '../adminQueries'
import type { AdminLibraryImportOptions, AdminLibraryOverview } from '../adminTypes'
import { formatNumber } from '../format'
import { ImportPreview } from './Workflow'

const MAX_FILE_MB = 20
type Mode = 'json' | 'preview' | 'judgments' | 'catalogue'
const TAB_LABELS: Record<Mode, string> = {
  json: 'adminAi.library.tabJson',
  preview: 'adminLegalWorkflow.preview.tab',
  judgments: 'adminAi.library.tabJudgments',
  catalogue: 'adminAi.library.tabCatalogue',
}

/** One server validation message per entry ("Entry 2: …"); the server names the field in plain words. */
function errorLines(error: unknown, t: TFunction): { key: string; label: string; message: string }[] {
  if (!(error instanceof ApiError) || !error.errors) return []
  return Object.entries(error.errors).map(([key, messages]) => {
    const match = /^sources\.(\d+)(?:\.|$)/.exec(key)
    const label = match ? t('adminAi.library.errorEntry', { entry: Number(match[1]) + 1 }) : key === 'file' ? t('adminAi.library.fileField') : t('adminAi.library.errorGeneral')
    return { key, label, message: messages[0] ?? '' }
  })
}

/** Bulk import of prepared JSON: a file or pasted text (acts with sections, judgments, amendments). */
function JsonImport() {
  const { t, i18n } = useTranslation()
  const importer = useImportLibrary()
  const [mode, setMode] = useState<'file' | 'paste'>('file')
  const [file, setFile] = useState<File | null>(null)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const inputId = useId()
  const lines = errorLines(importer.error, t)
  const message = lines.length > 0 ? t('adminAi.library.invalid') : formError(importer.error, t('adminAi.library.importError'), t('auth.networkError'))
  const result = importer.data

  const switchMode = (next: 'file' | 'paste') => {
    setMode(next)
    setProblem(null)
    importer.reset()
  }

  const pick = (picked: File | undefined) => {
    importer.reset()
    if (!picked) return
    if (!picked.name.toLowerCase().endsWith('.json')) {
      setProblem(t('adminAi.library.fileType'))
      setFile(null)
    } else if (picked.size > MAX_FILE_MB * 1024 * 1024) {
      setProblem(t('adminAi.library.fileSize', { mb: MAX_FILE_MB }))
      setFile(null)
    } else {
      setProblem(null)
      setFile(picked)
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setProblem(null)
    if (mode === 'file') {
      if (file) importer.mutate(file, { onSuccess: () => setFile(null) })
      return
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      setProblem(t('adminAi.library.invalidJson'))
      return
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setProblem(t('adminAi.library.jsonShape'))
      return
    }
    importer.mutate(parsed as object, { onSuccess: () => setText('') })
  }

  const ready = mode === 'file' ? file !== null : text.trim() !== ''

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <p className="text-sm text-muted">{t('adminAi.library.jsonIntro')}</p>
      <SegmentedControl
        label={t('adminAi.library.importMode')}
        value={mode}
        onChange={switchMode}
        options={[
          { value: 'file', label: t('adminAi.library.modeFile'), icon: FileJson },
          { value: 'paste', label: t('adminAi.library.modePaste') },
        ]}
        className="w-full sm:w-80"
      />

      {mode === 'file' ? (
        <div className="flex flex-col gap-2">
          <label
            htmlFor={inputId}
            className="inline-flex h-11 cursor-pointer items-center gap-2 self-start rounded-control border border-border bg-surface px-4 text-sm font-medium text-foreground shadow-card focus-within:ring-2 focus-within:ring-primary/30 hover:bg-surface-muted"
          >
            <Upload size={16} aria-hidden />
            {t('adminAi.library.chooseFile')}
            <input
              id={inputId}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(event) => {
                pick(event.target.files?.[0])
                event.target.value = ''
              }}
              data-testid="library-file"
            />
          </label>
          <p className="text-xs text-muted">{file ? t('adminAi.library.fileChosen', { name: file.name }) : t('adminAi.library.fileHint', { mb: MAX_FILE_MB })}</p>
        </div>
      ) : (
        <Textarea
          label={t('adminAi.library.pasteLabel')}
          hint={t('adminAi.library.pasteHint')}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            importer.reset()
          }}
          rows={10}
          spellCheck={false}
          textareaClassName="resize-y"
        />
      )}

      <details className="rounded-control border border-border bg-surface-muted px-3 py-2 text-sm">
        <summary className="cursor-pointer font-medium text-foreground">{t('adminAi.library.formatTitle')}</summary>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-xs text-muted">
          <li>{t('adminAi.library.formatBatch')}</li>
          <li>{t('adminAi.library.formatAct')}</li>
          <li>{t('adminAi.library.formatStatus')}</li>
          <li>{t('adminAi.library.formatAmendments')}</li>
          <li>{t('adminAi.library.formatJudgment')}</li>
          <li>{t('adminAi.library.formatSource')}</li>
          <li>{t('adminAi.library.formatReplace')}</li>
        </ul>
      </details>

      {problem ? (
        <Alert tone="danger" role="alert">
          <span data-testid="library-problem">{problem}</span>
        </Alert>
      ) : null}
      {message ? (
        <Alert tone="danger" role="alert">
          <span data-testid="library-import-error">{message}</span>
          {lines.length > 0 ? (
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-5" data-testid="library-errors">
              {lines.map((line) => (
                <li key={line.key} className="break-words">
                  <span className="font-medium text-foreground">{line.label}:</span> {line.message}
                </li>
              ))}
            </ul>
          ) : null}
        </Alert>
      ) : null}
      {result ? (
        <Alert tone="success" role="status">
          <span data-testid="library-imported">
            {t('adminAi.library.imported', { count: result.imported.length, replaced: formatNumber(result.replaced, i18n.resolvedLanguage) })}
            {result.unchanged ? ` ${t('adminAi.library.importedUnchanged', { count: result.unchanged })}` : ''}
          </span>
        </Alert>
      ) : null}

      <Button type="submit" icon={Upload} className="self-start" disabled={!ready} loading={importer.isPending}>
        {t('adminAi.library.import')}
      </Button>
    </form>
  )
}

/**
 * Judgments from the free open datasets (CC-BY-4.0), chosen by court and year. The run
 * happens in the background; each judgment is kept only when its text checks out.
 */
function JudgmentImport({ options, busy }: { options: AdminLibraryImportOptions | undefined; busy: boolean }) {
  const { t } = useTranslation()
  const start = useStartLibraryRun()
  const [source, setSource] = useState<'sc_open_data' | 'hc_open_data'>('sc_open_data')
  // null until edited: the field then starts at the latest year the dataset can have.
  const [year, setYear] = useState<string | null>(null)
  const [court, setCourt] = useState('')
  const [bench, setBench] = useState('')
  const [limit, setLimit] = useState('25')
  const [offset, setOffset] = useState('0')
  const [minSize, setMinSize] = useState('100')
  const yearText = year ?? String(options?.years.max ?? '')
  const yearNumber = yearText.trim() === '' ? Number.NaN : Number(yearText)
  const high = source === 'hc_open_data'
  const yearValid = options !== undefined && Number.isInteger(yearNumber) && yearNumber >= options.years.min && yearNumber <= options.years.max
  const benches = useAdminLibraryBenches(yearNumber, court, high && yearValid)
  const errors = fieldErrors(start.error)
  const message = formError(start.error, t('adminAi.library.runStartError'), t('auth.networkError'))
  const started = start.data && typeof start.variables !== 'string' ? start.data : null

  if (!options) return <SkeletonRows rows={3} label={t('ui.loading')} avatar={false} />

  const submit = (event: FormEvent) => {
    event.preventDefault()
    start.mutate({
      type: source,
      year: yearNumber,
      limit: Number(limit),
      offset: Number(offset) || 0,
      ...(high ? { court, bench, min_size_kb: Number(minSize) || 0 } : {}),
    })
  }
  const ready = Number(limit) > 0 && yearValid && (!high || (court !== '' && bench !== ''))
  const benchHint =
    court !== '' && benches.isPending ? t('adminAi.library.benchesLoading') : benches.data && benches.data.benches.length === 0 ? t('adminAi.library.benchesNone') : t('adminAi.library.benchHint')

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="library-judgment-import">
      <p className="text-sm text-muted">{t('adminAi.library.judgmentsIntro', { license: options.license })}</p>
      <SegmentedControl
        label={t('adminAi.library.judgmentSource')}
        value={source}
        onChange={(next) => {
          setSource(next)
          start.reset()
        }}
        options={[
          { value: 'sc_open_data', label: t('adminAi.library.sourceSupremeCourt') },
          { value: 'hc_open_data', label: t('adminAi.library.sourceHighCourt') },
        ]}
        className="w-full sm:w-96"
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Input
          type="number"
          inputMode="numeric"
          label={t('adminAi.library.year')}
          min={options.years.min}
          max={options.years.max}
          value={yearText}
          onChange={(event) => {
            setYear(event.target.value)
            setBench('')
          }}
          error={errors.year}
        />
        {high ? (
          <>
            <Select
              label={t('adminAi.library.court')}
              value={court}
              onChange={(event) => {
                setCourt(event.target.value)
                setBench('')
              }}
              error={errors.court}
            >
              <option value="">{t('adminAi.library.chooseCourt')}</option>
              {options.high_courts.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </Select>
            <Select
              label={t('adminAi.library.bench')}
              value={bench}
              onChange={(event) => setBench(event.target.value)}
              disabled={court === '' || !benches.data}
              error={errors.bench ?? (benches.isError ? t('adminAi.library.benchesError') : undefined)}
              hint={benchHint}
            >
              <option value="">{t('adminAi.library.chooseBench')}</option>
              {(benches.data?.benches ?? []).map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </Select>
          </>
        ) : null}
        <Input
          type="number"
          inputMode="numeric"
          label={t('adminAi.library.limit')}
          hint={t('adminAi.library.limitHint', { max: options.max_per_run })}
          min={1}
          max={options.max_per_run}
          value={limit}
          onChange={(event) => setLimit(event.target.value)}
          error={errors.limit}
        />
        <Input
          type="number"
          inputMode="numeric"
          label={t('adminAi.library.offset')}
          hint={t('adminAi.library.offsetHint')}
          min={0}
          value={offset}
          onChange={(event) => setOffset(event.target.value)}
          error={errors.offset}
        />
        {high ? (
          <Input
            type="number"
            inputMode="numeric"
            label={t('adminAi.library.minSize')}
            hint={t('adminAi.library.minSizeHint')}
            min={0}
            value={minSize}
            onChange={(event) => setMinSize(event.target.value)}
            error={errors.min_size_kb}
          />
        ) : null}
      </div>
      <p className="text-xs text-muted">{t('adminAi.library.judgmentsChecks')}</p>

      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      {started ? (
        <Alert tone="success" role="status">
          <span data-testid="library-run-started">{t('adminAi.library.runStarted')}</span>
        </Alert>
      ) : null}
      <Button type="submit" icon={Download} className="self-start" disabled={!ready || busy} loading={start.isPending}>
        {t('adminAi.library.startImport')}
      </Button>
      {busy ? <p className="text-xs text-muted">{t('adminAi.library.busy')}</p> : null}
    </form>
  )
}

/** The official links and facts of the main central acts: never their text. */
function CatalogueImport({ catalogue }: { catalogue: AdminLibraryOverview['catalogue'] | undefined }) {
  const { t, i18n } = useTranslation()
  const add = useAddActCatalogue()
  const message = formError(add.error, t('adminAi.library.importError'), t('auth.networkError'))
  const result = add.data
  const n = (value: number | undefined) => formatNumber(value ?? 0, i18n.resolvedLanguage)

  return (
    <div className="flex flex-col gap-4" data-testid="library-catalogue">
      <p className="text-sm text-muted">{t('adminAi.library.catalogueIntro')}</p>
      <Alert tone="warning" title={t('adminAi.library.catalogueNoTextTitle')}>
        {t('adminAi.library.catalogueNoText')}
      </Alert>
      {catalogue ? (
        <p className="text-xs text-muted" data-testid="library-catalogue-state">
          {t('adminAi.library.catalogueState', {
            acts: n(catalogue.acts),
            inLibrary: n(catalogue.in_library),
            date: catalogue.verified_on ? formatDate(catalogue.verified_on, i18n.resolvedLanguage) : '—',
          })}
        </p>
      ) : null}
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      {result ? (
        <Alert tone="success" role="status">
          <span data-testid="library-catalogue-added">
            {t('adminAi.library.catalogueAdded', { created: n(result.created), updated: n(result.updated), unchanged: n(result.unchanged) })}
          </span>
        </Alert>
      ) : null}
      <Button icon={Link2} className="self-start" loading={add.isPending} onClick={() => add.mutate()}>
        {t('adminAi.library.catalogueAdd')}
      </Button>
    </div>
  )
}

/** Everything that adds to the library: prepared JSON, court judgments from open data, official act links. */
export function ImportCard({ options, overview }: { options: AdminLibraryImportOptions | undefined; overview: AdminLibraryOverview | undefined }) {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  // Phase 16: a JSON import (direct or with a preview) needs `legal.create`; open-data runs and act links `legal.edit`.
  const modes: Mode[] = [...(can('legal.create') ? (['json', 'preview'] as const) : []), ...(can('legal.edit') ? (['judgments', 'catalogue'] as const) : [])]
  const [chosen, setMode] = useState<Mode>('json')
  const mode = modes.includes(chosen) ? chosen : modes[0]
  const label = t('adminAi.library.importTabs')
  if (!mode) return null

  return (
    <Card role="region" aria-labelledby="library-import-heading" data-testid="library-import">
      <CardHeader id="library-import-heading" title={t('adminAi.library.importTitle')} description={t('adminAi.library.importDescription')} />
      <CardBody className="flex flex-col gap-4">
        <Tabs
          label={label}
          value={mode}
          onChange={setMode}
          items={modes.map((value) => ({ value, label: t(TAB_LABELS[value]) }))}
        />
        <TabPanel label={label} value={mode}>
          {mode === 'json' ? (
            <JsonImport />
          ) : mode === 'preview' ? (
            <ImportPreview />
          ) : mode === 'judgments' ? (
            <JudgmentImport options={options} busy={Boolean(overview?.active_run)} />
          ) : (
            <CatalogueImport catalogue={overview?.catalogue} />
          )}
        </TabPanel>
      </CardBody>
    </Card>
  )
}
