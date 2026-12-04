// Instruments the analyzer accepts: S&P 500 and NASDAQ-100 constituents, plus the indexes, ETFs and futures.
// The constituent list is a static snapshot; index membership changes a few times a year.
import type { Instrument } from './types.ts'

const SPECIAL: Instrument[] = [
  { symbol: 'QQQ', name: 'Invesco QQQ — ETF על NASDAQ-100', kind: 'etf', yahoo: 'QQQ' },
  { symbol: 'SPY', name: 'SPDR S&P 500 — ETF על S&P 500', kind: 'etf', yahoo: 'SPY' },
  { symbol: 'NQ', name: 'חוזה NASDAQ-100 (E-mini)', kind: 'future', yahoo: 'NQ=F', pointValue: 20, micro: { symbol: 'MNQ', pointValue: 2 } },
  { symbol: 'ES', name: 'חוזה S&P 500 (E-mini)', kind: 'future', yahoo: 'ES=F', pointValue: 50, micro: { symbol: 'MES', pointValue: 5 } },
  { symbol: 'NDX', name: 'מדד NASDAQ-100', kind: 'index', yahoo: '^NDX' },
  { symbol: 'SPX', name: 'מדד S&P 500', kind: 'index', yahoo: '^GSPC' },
]

const NAMES: Record<string, string> = {
  AAPL: 'Apple', MSFT: 'Microsoft', NVDA: 'NVIDIA', AMZN: 'Amazon', GOOGL: 'Alphabet (A)', GOOG: 'Alphabet (C)', META: 'Meta',
  TSLA: 'Tesla', AVGO: 'Broadcom', 'BRK-B': 'Berkshire Hathaway', JPM: 'JPMorgan', LLY: 'Eli Lilly', V: 'Visa', MA: 'Mastercard',
  NFLX: 'Netflix', COST: 'Costco', WMT: 'Walmart', XOM: 'Exxon Mobil', ORCL: 'Oracle', AMD: 'AMD', PLTR: 'Palantir', INTC: 'Intel',
  CRM: 'Salesforce', ADBE: 'Adobe', QCOM: 'Qualcomm', MU: 'Micron', BA: 'Boeing', DIS: 'Disney', NKE: 'Nike', PYPL: 'PayPal',
  UBER: 'Uber', COIN: 'Coinbase', HOOD: 'Robinhood', SMCI: 'Super Micro', ARM: 'Arm', ASML: 'ASML', SHOP: 'Shopify', MSTR: 'Strategy',
  BAC: 'Bank of America', GS: 'Goldman Sachs', KO: 'Coca-Cola', PEP: 'PepsiCo', MCD: "McDonald's", SBUX: 'Starbucks', HD: 'Home Depot',
  UNH: 'UnitedHealth', JNJ: 'Johnson & Johnson', PFE: 'Pfizer', CVX: 'Chevron', T: 'AT&T', VZ: 'Verizon', CSCO: 'Cisco', IBM: 'IBM',
  ABNB: 'Airbnb', PANW: 'Palo Alto Networks', CRWD: 'CrowdStrike', NOW: 'ServiceNow', AMAT: 'Applied Materials', LRCX: 'Lam Research',
  MRVL: 'Marvell', TXN: 'Texas Instruments', GE: 'GE Aerospace', CAT: 'Caterpillar', F: 'Ford', GM: 'General Motors', DAL: 'Delta',
}

const SP500 = `A AAPL ABBV ABNB ABT ACGL ACN ADBE ADI ADM ADP ADSK AEE AEP AES AFL AIG AIZ AJG AKAM ALB ALGN ALL ALLE AMAT AMCR AMD AME
AMGN AMP AMT AMZN ANET AON AOS APA APD APH APO APP APTV ARE ATO AVB AVGO AVY AWK AXON AXP AZO BA BAC BALL BAX BBY BDX BEN BF-B BG BIIB
BK BKNG BKR BLDR BLK BMY BR BRK-B BRO BSX BX BXP C CAG CAH CARR CAT CB CBOE CBRE CCI CCL CDNS CDW CEG CF CFG CHD CHRW CHTR CI CINF CL
CLX CMCSA CME CMG CMI CMS CNC CNP COF COIN COO COP COR COST CPAY CPB CPRT CPT CRL CRM CRWD CSCO CSGP CSX CTAS CTRA CTSH CTVA CVS CVX D
DAL DASH DAY DD DDOG DE DECK DELL DG DGX DHI DHR DIS DLR DLTR DOC DOV DOW DPZ DRI DTE DUK DVA DVN DXCM EA EBAY ECL ED EFX EG EIX EL ELV
EME EMR EOG EPAM EQIX EQR EQT ERIE ES ESS ETN ETR EVRG EW EXC EXE EXPD EXPE EXR F FANG FAST FCX FDS FDX FE FFIV FI FICO FIS FITB FOX
FOXA FRT FSLR FTNT FTV GD GDDY GE GEHC GEN GEV GILD GIS GL GLW GM GNRC GOOG GOOGL GPC GPN GRMN GS GWW HAL HAS HBAN HCA HD HIG HII HLT
HOLX HON HOOD HPE HPQ HRL HSIC HST HSY HUBB HUM HWM IBKR IBM ICE IDXX IEX IFF INCY INTC INTU INVH IP IPG IQV IR IRM ISRG IT ITW IVZ J
JBHT JBL JCI JKHY JNJ JPM K KDP KEY KEYS KHC KIM KKR KLAC KMB KMI KMX KO KR KVUE L LDOS LEN LH LHX LII LIN LKQ LLY LMT LNT LOW LRCX
LULU LUV LVS LW LYB LYV MA MAA MAR MAS MCD MCHP MCK MCO MDLZ MDT MET META MGM MHK MKC MKTX MLM MMC MMM MNST MO MOH MOS MPC MPWR MRK
MRNA MS MSCI MSFT MSI MTB MTCH MTD MU NCLH NDAQ NDSN NEE NEM NFLX NI NKE NOC NOW NRG NSC NTAP NTRS NUE NVDA NVR NWS NWSA NXPI O ODFL
OKE OMC ON ORCL ORLY OTIS OXY PANW PAYC PAYX PCAR PCG PEG PEP PFE PFG PG PGR PH PHM PKG PLD PLTR PM PNC PNR PNW PODD POOL PPG PPL PRU
PSA PSX PTC PWR PYPL QCOM RCL REG REGN RF RJF RL RMD ROK ROL ROP ROST RSG RTX RVTY SBAC SBUX SCHW SHW SJM SLB SMCI SNA SNPS SO SOLV
SPG SPGI SRE STE STLD STT STX STZ SW SWK SWKS SYF SYK SYY T TAP TDG TDY TECH TEL TER TFC TGT TJX TKO TMO TMUS TPL TPR TRGP TRMB TROW
TRV TSCO TSLA TSN TT TTD TTWO TXN TXT TYL UAL UBER UDR UHS ULTA UNH UNP UPS URI USB V VICI VLO VLTO VMC VRSK VRSN VRTX VST VTR VTRS VZ
WAB WAT WBA WBD WDAY WDC WEC WELL WFC WM WMB WMT WRB WSM WST WTW WY WYNN XEL XOM XYL XYZ YUM ZBH ZBRA ZTS`

// NASDAQ-100 members that are not in the S&P 500
const NDX_ONLY = 'ARM ASML AZN CCEP GFS MELI PDD TEAM MRVL ZS MSTR SHOP TRI'

const stocks: Instrument[] = Array.from(new Set(`${SP500} ${NDX_ONLY}`.split(/\s+/).filter(Boolean)))
  // ES clashes with the futures symbol; the stock (Eversource) stays reachable as ES.N
  .map((s) => (s === 'ES' ? { symbol: 'ES.N', name: 'Eversource Energy', kind: 'stock' as const, yahoo: 'ES' } : { symbol: s, name: NAMES[s] ?? s, kind: 'stock' as const, yahoo: s }))

export const INSTRUMENTS: Instrument[] = [...SPECIAL, ...stocks]

const bySymbol = new Map(INSTRUMENTS.map((i) => [i.symbol, i]))

export function findInstrument(symbol: string): Instrument | undefined {
  const s = symbol.trim().toUpperCase().replace(/^\^/, '').replace('.', '-')
  return bySymbol.get(s) ?? bySymbol.get(symbol.trim().toUpperCase())
}

/** Prefix matches on the symbol first, then substring matches on the name. */
export function searchInstruments(q: string, limit = 8): Instrument[] {
  const s = q.trim().toUpperCase()
  if (!s) return SPECIAL.slice(0, limit)
  const starts = INSTRUMENTS.filter((i) => i.symbol.startsWith(s))
  const names = INSTRUMENTS.filter((i) => !i.symbol.startsWith(s) && i.name.toUpperCase().includes(s))
  // exact match first, then well-known names, then shorter symbols
  const rank = (i: Instrument) => (i.symbol === s ? 0 : i.name !== i.symbol ? 1 : 2)
  return [...starts.sort((a, b) => rank(a) - rank(b) || a.symbol.length - b.symbol.length), ...names].slice(0, limit)
}

/**
 * Any US-listed ticker, including ones outside the built-in list (new listings, small caps).
 * Only the shape is checked here; the data source confirms the ticker exists when candles are fetched.
 */
export function resolveInstrument(symbol: string, name?: string, kind?: string): Instrument | undefined {
  const known = findInstrument(symbol)
  if (known) return known
  const s = symbol.trim().toUpperCase()
  if (!/^[A-Z]{1,5}([.-][A-Z])?$/.test(s)) return undefined
  return { symbol: s, name: name && name.trim() ? name.trim().slice(0, 80) : s, kind: kind === 'etf' ? 'etf' : 'stock', yahoo: s.replace('.', '-') }
}

// NASDAQ (three tiers), NYSE, NYSE American, NYSE Arca, Cboe BZX
const US_EXCHANGES = ['NMS', 'NGM', 'NCM', 'NYQ', 'ASE', 'PCX', 'BTS']

/** Stocks and ETFs on US exchanges from a Yahoo search response, in Yahoo's relevance order. */
export function parseYahooSearch(json: unknown, limit = 8): Instrument[] {
  const quotes = (json as { quotes?: unknown } | null)?.quotes
  if (!Array.isArray(quotes)) return []
  const out: Instrument[] = []
  for (const raw of quotes) {
    const q = raw as { symbol?: unknown; exchange?: unknown; quoteType?: unknown; shortname?: unknown; longname?: unknown }
    if (!q || typeof q.symbol !== 'string' || typeof q.exchange !== 'string' || US_EXCHANGES.indexOf(q.exchange) < 0) continue
    if (q.quoteType !== 'EQUITY' && q.quoteType !== 'ETF') continue
    const name = typeof q.longname === 'string' ? q.longname : typeof q.shortname === 'string' ? q.shortname : ''
    // leveraged and inverse funds are often tagged EQUITY; the name tells them apart
    const etf = q.quoteType === 'ETF' || /\bETF\b|\b[23]x\b|ultra|daily/i.test(name)
    const inst = resolveInstrument(q.symbol, name, etf ? 'etf' : 'stock')
    if (inst && !out.some((o) => o.symbol === inst.symbol)) out.push(inst)
    if (out.length >= limit) break
  }
  return out
}
