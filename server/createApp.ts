import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import {
  GALLERY_STORAGE_BUCKET,
  createAdminClient,
  createClient,
  isServerSupabaseConfigured,
  isSupabaseAdminConfigured,
  supabaseSessionMiddleware,
} from '../src/lib/supabase/server.js';

type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED';

interface BookingApiRecord {
  id: string;
  customer_name: string;
  whatsapp_number: string;
  event_type: string;
  event_date: string;
  event_location: string;
  preferred_design: string;
  additional_requirements: string;
  status: BookingStatus;
  created_at: string;
  updated_at: string;
}

interface SupabaseBookingRow {
  id: string;
  booking_id: string;
  customer_name: string;
  whatsapp_number: string;
  event_type: string;
  event_date: string;
  event_location: string;
  preferred_design: string;
  additional_requirements: string;
  status: BookingStatus;
  created_at: string;
  updated_at: string;
}

interface GalleryRecord {
  id: string;
  seed_key?: string | null;
  image_name: string;
  image_url: string;
  back_url: string;
  category: string;
  tags: string[];
  description: string;
  zoom: number;
  x: number;
  y: number;
  back_zoom: number;
  back_x: number;
  back_y: number;
  is_uploaded: boolean;
  storage_provider?: string;
  created_at: string;
  updated_at?: string;
}

const VALID_CATEGORIES = [
  'Bridal Mehendi',
  'Arabic Mehendi',
  'Traditional Mehendi',
  'Minimal Mehendi',
  'Engagement Mehendi',
  'Front Hand',
  'Back Hand',
  'Full Hand',
  'Feet Mehendi',
] as const;

const VALID_STATUSES: BookingStatus[] = ['PENDING', 'CONFIRMED', 'CANCELLED'];
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function mapCategoryToTags(category: string): string[] {
  const c = category.toLowerCase();
  if (c.includes('bridal')) return ['BRIDAL', 'TRADITIONAL', 'FRONT HAND', 'FULL HAND'];
  if (c.includes('arabic')) return ['ARABIC', 'FRONT HAND'];
  if (c.includes('traditional')) return ['TRADITIONAL', 'BRIDAL', 'FULL HAND'];
  if (c.includes('minimal')) return ['MINIMAL', 'BACK HAND'];
  if (c.includes('engagement')) return ['ENGAGEMENT', 'BACK HAND'];
  if (c.includes('front')) return ['FRONT HAND'];
  if (c.includes('back')) return ['BACK HAND'];
  if (c.includes('full')) return ['FULL HAND', 'BRIDAL'];
  if (c.includes('feet')) return ['FEET MEHENDI'];
  return ['BRIDAL'];
}

function defaultGallerySeedRows() {
  return [
    {
      seed_key: 'seed-0',
      image_name: 'ROYAL DULHAN FULL HAND',
      image_url: '/src/assets/images/mehendi_bridal_full_1798028242742.jpg',
      back_url: '/src/assets/images/mehendi_bridal_full_1798028242742.jpg',
      category: 'Bridal Mehendi',
      tags: ['BRIDAL', 'TRADITIONAL', 'FRONT HAND', 'FULL HAND'],
      description: 'Intricate dulhan portraiture framed by lotus mandalas, fine jali latticework and symmetrical peacock motifs.',
      zoom: 1.06, x: 0, y: 0.02, back_zoom: 1.85, back_x: 0, back_y: -0.06,
      is_uploaded: false,
    },
    {
      seed_key: 'seed-1',
      image_name: 'ARABIC LOTUS TRAIL',
      image_url: '/src/assets/images/mehendi_arabic_flow_1798028242640.jpg',
      back_url: '/src/assets/images/mehendi_arabic_flow_1798028242640.jpg',
      category: 'Arabic Mehendi',
      tags: ['ARABIC', 'FRONT HAND'],
      description: 'Bold shaded lotus petals flowing diagonally across the palm and wrist with graceful negative space.',
      zoom: 1.04, x: 0, y: 0.01, back_zoom: 1.9, back_x: 0.05, back_y: 0.14,
      is_uploaded: false,
    },
    {
      seed_key: 'seed-2',
      image_name: 'RAJASTHANI JALI BRIDAL',
      image_url: '/src/assets/images/mehendi_traditional_rajasthani_1798028242169.jpg',
      back_url: '/src/assets/images/mehendi_traditional_rajasthani_1798028242169.jpg',
      category: 'Traditional Mehendi',
      tags: ['BRIDAL', 'TRADITIONAL', 'FRONT HAND', 'FULL HAND'],
      description: 'Heritage Rajasthani palms woven with fine jali grids, royal elephant borders and temple arched cuffs.',
      zoom: 1.06, x: 0, y: 0.02, back_zoom: 1.95, back_x: 0, back_y: -0.08,
      is_uploaded: false,
    },
    {
      seed_key: 'seed-3',
      image_name: 'MINIMAL BOTANICAL VINE',
      image_url: '/src/assets/images/mehendi_minimal_back_1798028243948.jpg',
      back_url: '/src/assets/images/mehendi_minimal_back_1798028243948.jpg',
      category: 'Minimal Mehendi',
      tags: ['MINIMAL', 'BACK HAND'],
      description: 'A slender leafing vine sweeping down the wrist with a delicate crescent and airy finger dotwork.',
      zoom: 1.06, x: 0, y: 0, back_zoom: 1.85, back_x: 0.04, back_y: 0.1,
      is_uploaded: false,
    },
    {
      seed_key: 'seed-4',
      image_name: 'ENGAGEMENT LOTUS CUFFS',
      image_url: '/src/assets/images/mehendi_engagement_hands_1798028243620.jpg',
      back_url: '/src/assets/images/mehendi_engagement_hands_1798028243620.jpg',
      category: 'Engagement Mehendi',
      tags: ['ENGAGEMENT', 'BACK HAND', 'ARABIC'],
      description: 'Scalloped floral cuffs centered around shaded lotus medallions and fine lacework fingertips.',
      zoom: 1.08, x: 0, y: 0, back_zoom: 1.92, back_x: 0.08, back_y: 0.06,
      is_uploaded: false,
    },
    {
      seed_key: 'seed-5',
      image_name: 'BRIDAL TEMPLE FEET',
      image_url: '/src/assets/images/mehendi_feet_bridal_1798028245808.jpg',
      back_url: '/src/assets/images/mehendi_feet_bridal_1798028245808.jpg',
      category: 'Feet Mehendi',
      tags: ['BRIDAL', 'TRADITIONAL', 'FEET MEHENDI'],
      description: 'Symmetrical ankle domes paired with paisley arches and delicate floral rings across both bridal feet.',
      zoom: 1.06, x: 0, y: 0, back_zoom: 1.85, back_x: 0.02, back_y: 0.14,
      is_uploaded: false,
    },
    {
      seed_key: 'seed-6',
      image_name: 'PEACOCK MANDALA PALMS',
      image_url: '/src/assets/images/mehendi_traditional_rajasthani_1798028242169.jpg',
      back_url: '/src/assets/images/mehendi_bridal_full_1798028242742.jpg',
      category: 'Front Hand',
      tags: ['TRADITIONAL', 'BRIDAL', 'FRONT HAND', 'FULL HAND'],
      description: 'Twin royal peacocks set below intricate checks, finished with heritage arches along each wrist.',
      zoom: 1.38, x: 0, y: 0.18, back_zoom: 1.5, back_x: 0, back_y: 0.18,
      is_uploaded: false,
    },
    {
      seed_key: 'seed-7',
      image_name: 'CRESCENT ARABIC FLOW',
      image_url: '/src/assets/images/mehendi_arabic_backhand_1798029232397.jpg',
      back_url: '/src/assets/images/mehendi_arabic_backhand_1798029232397.jpg',
      category: 'Back Hand',
      tags: ['ARABIC', 'MINIMAL', 'BACK HAND'],
      description: 'Modern Arabic florals sculpted along the back of the hand with fine leaves and airy spacing.',
      zoom: 1.08, x: 0, y: 0.02, back_zoom: 1.85, back_x: 0.04, back_y: 0.06,
      is_uploaded: false,
    },
    {
      seed_key: 'seed-8',
      image_name: 'SAFFRON RING CEREMONY',
      image_url: '/src/assets/images/mehendi_engagement_hands_1798028243620.jpg',
      back_url: '/src/assets/images/mehendi_engagement_hands_1798028243620.jpg',
      category: 'Engagement Mehendi',
      tags: ['ENGAGEMENT', 'BRIDAL', 'BACK HAND', 'FULL HAND'],
      description: 'Designed to frame your engagement ring with fine petal medallions and lacework wrist bands.',
      zoom: 1.4, x: 0.06, y: -0.1, back_zoom: 1.85, back_x: -0.06, back_y: 0.12,
      is_uploaded: false,
    },
    {
      seed_key: 'seed-9',
      image_name: 'DAINTY FINGER CRESCENT',
      image_url: '/src/assets/images/mehendi_minimal_back_1798028243948.jpg',
      back_url: '/src/assets/images/mehendi_minimal_back_1798028243948.jpg',
      category: 'Minimal Mehendi',
      tags: ['MINIMAL', 'BACK HAND'],
      description: 'Subtle modern botanicals for intimate celebrations, sangeet nights and festive gatherings.',
      zoom: 1.45, x: 0, y: -0.22, back_zoom: 1.12, back_x: 0, back_y: 0.02,
      is_uploaded: false,
    },
    {
      seed_key: 'seed-10',
      image_name: 'PAYAL ANKLE ADORNMENT',
      image_url: '/src/assets/images/mehendi_feet_bridal_1798028245808.jpg',
      back_url: '/src/assets/images/mehendi_feet_bridal_1798028245808.jpg',
      category: 'Feet Mehendi',
      tags: ['FEET MEHENDI', 'TRADITIONAL'],
      description: 'Ornate anklet-inspired borders with fine dotting and geometric temple patterns for celebrations.',
      zoom: 1.48, x: 0.04, y: 0.22, back_zoom: 1.48, back_x: -0.02, back_y: -0.22,
      is_uploaded: false,
    },
    {
      seed_key: 'seed-11',
      image_name: 'DULHAN STORY FOREARMS',
      image_url: '/src/assets/images/mehendi_bridal_full_1798028242742.jpg',
      back_url: '/src/assets/images/mehendi_traditional_rajasthani_1798028242169.jpg',
      category: 'Full Hand',
      tags: ['BRIDAL', 'TRADITIONAL', 'FRONT HAND', 'FULL HAND'],
      description: 'Custom wedding storyline blending bride and groom figurines with delicate lotus wrist borders.',
      zoom: 1.5, x: 0, y: -0.18, back_zoom: 1.5, back_x: 0, back_y: -0.12,
      is_uploaded: false,
    },
  ];
}

function mapBookingRow(row: SupabaseBookingRow): BookingApiRecord {
  return {
    id: row.booking_id,
    customer_name: row.customer_name,
    whatsapp_number: row.whatsapp_number,
    event_type: row.event_type,
    event_date: row.event_date,
    event_location: row.event_location,
    preferred_design: row.preferred_design,
    additional_requirements: row.additional_requirements,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function sortGalleryRows(rows: GalleryRecord[]): GalleryRecord[] {
  return rows.slice().sort((a, b) => {
    if (a.is_uploaded !== b.is_uploaded) return a.is_uploaded ? -1 : 1;
    if (a.is_uploaded && b.is_uploaded) {
      return a.created_at < b.created_at ? 1 : -1;
    }
    const aNum = a.seed_key ? Number(/^seed-(\d+)$/.exec(a.seed_key)?.[1] ?? 999) : 999;
    const bNum = b.seed_key ? Number(/^seed-(\d+)$/.exec(b.seed_key)?.[1] ?? 999) : 999;
    return aNum - bNum;
  });
}

let gallerySeedChecked = false;

async function ensureGallerySeededInSupabase(): Promise<void> {
  if (gallerySeedChecked || !isSupabaseAdminConfigured()) return;
  try {
    const supabaseAdmin = createAdminClient();
    const { count, error } = await supabaseAdmin
      .from('gallery')
      .select('id', { count: 'exact', head: true });
    if (error) return;
    if ((count ?? 0) === 0) {
      const { error: seedError } = await supabaseAdmin
        .from('gallery')
        .upsert(defaultGallerySeedRows(), { onConflict: 'seed_key', ignoreDuplicates: true });
      if (!seedError) gallerySeedChecked = true;
      return;
    }
    gallerySeedChecked = true;
  } catch {
    // Retry on next request if Supabase is temporarily unavailable
  }
}

async function generateNextBookingId(): Promise<string> {
  const supabaseAdmin = createAdminClient();
  const { data } = await supabaseAdmin
    .from('bookings')
    .select('booking_id')
    .order('created_at', { ascending: false })
    .limit(100);

  let maxNum = 1000;
  if (Array.isArray(data)) {
    for (const row of data) {
      const match = /^SMA-(\d+)$/i.exec(String(row.booking_id || ''));
      if (match) {
        const num = Number(match[1]);
        if (Number.isFinite(num) && num > maxNum) maxNum = num;
      }
    }
  }
  return `SMA-${maxNum + 1}`;
}

function safeCompareStrings(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function extractBearer(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const tok = auth.slice(7).trim();
  return tok.length > 0 ? tok : null;
}

function hasValidSameOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
    const host = String(req.headers.host || '').toLowerCase();
    return Boolean((forwardedHost && originHost === forwardedHost) || (host && originHost === host));
  } catch {
    return false;
  }
}

interface AuthedRequest extends Request {
  adminEmail?: string;
  adminUserId?: string;
}

async function isAdminUser(userId: string): Promise<boolean> {
  const supabaseAdmin = createAdminClient();
  const { data, error } = await supabaseAdmin
    .from('admins')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  return !error && Boolean(data);
}

async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!isServerSupabaseConfigured() || !isSupabaseAdminConfigured()) {
    res.status(503).json({
      error: 'Supabase is not fully configured on the server. Add SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, and SUPABASE_SERVICE_ROLE_KEY.',
    });
    return;
  }

  const bearerToken = extractBearer(req);
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());

  if (!bearerToken && isMutation && !hasValidSameOrigin(req)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }

  try {
    let userId: string | null = null;
    let userEmail: string | undefined;

    if (bearerToken) {
      const supabaseAdmin = createAdminClient();
      const { data, error } = await supabaseAdmin.auth.getUser(bearerToken);
      if (error || !data.user) {
        res.status(401).json({ error: 'Session expired. Please sign in again.' });
        return;
      }
      userId = data.user.id;
      userEmail = data.user.email;
    } else {
      const supabase = createClient(req, res);
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      userId = data.user.id;
      userEmail = data.user.email;
    }

    const allowed = await isAdminUser(userId);
    if (!allowed) {
      res.status(403).json({ error: 'This account does not have admin access.' });
      return;
    }

    req.adminUserId = userId;
    req.adminEmail = userEmail || '';
    next();
  } catch {
    res.status(401).json({ error: 'Unable to verify admin session.' });
  }
}

const rateMap = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(bucket: string, ip: string, maxReq: number, windowMs: number): boolean {
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const entry = rateMap.get(key);
  if (!entry || entry.resetAt < now) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxReq) return false;
  entry.count += 1;
  return true;
}

function normalizePhoneTail(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function sanitizeText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isValidImageBuffer(buf: Buffer, ext: string): boolean {
  if (buf.length < 12) return false;
  if (ext === 'jpg' || ext === 'jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === 'png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (ext === 'webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function parseValidatedImageDataUrl(dataUrl: string): { buf: Buffer; ext: string; contentType: string } {
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Only JPG, PNG, and WEBP image uploads are allowed.');
  }
  const rawExt = match[1].toLowerCase();
  const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
  const contentType = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length > 6 * 1024 * 1024) {
    throw new Error('Each image must be smaller than 6 MB.');
  }
  if (!isValidImageBuffer(buf, ext)) {
    throw new Error('Uploaded file content does not match a valid image format.');
  }
  return { buf, ext, contentType };
}

function extractStoragePathFromPublicUrl(imageUrl: string): string | null {
  const candidates = [
    `/storage/v1/object/public/${encodeURIComponent(GALLERY_STORAGE_BUCKET)}/`,
    `/storage/v1/object/public/${GALLERY_STORAGE_BUCKET}/`,
  ];
  let idx = -1;
  let marker = '';
  for (const c of candidates) {
    const pos = imageUrl.indexOf(c);
    if (pos !== -1) {
      idx = pos;
      marker = c;
      break;
    }
  }
  if (idx === -1) return null;
  const objectPath = decodeURIComponent(imageUrl.slice(idx + marker.length).split('?')[0]);
  if (!/^[a-f0-9-]+\.(jpg|jpeg|png|webp)$/i.test(objectPath)) return null;
  return objectPath;
}

async function uploadImageToSupabaseStorage(dataUrl: string): Promise<{ publicUrl: string; objectPath: string }> {
  const { buf, ext, contentType } = parseValidatedImageDataUrl(dataUrl);
  const objectPath = `${crypto.randomUUID()}.${ext}`;
  const supabaseAdmin = createAdminClient();

  const { error } = await supabaseAdmin.storage
    .from(GALLERY_STORAGE_BUCKET)
    .upload(objectPath, buf, {
      contentType,
      cacheControl: '31536000',
      upsert: false,
    });

  if (error) {
    throw new Error(`Failed to upload image to Supabase Storage. Ensure the "${GALLERY_STORAGE_BUCKET}" bucket exists and is public.`);
  }

  const { data } = supabaseAdmin.storage
    .from(GALLERY_STORAGE_BUCKET)
    .getPublicUrl(objectPath);

  return { publicUrl: data.publicUrl, objectPath };
}

/**
 * Shared Express API app used by both the standalone Node server (`server.ts`)
 * and Vercel Serverless Functions (`api/index.ts`).
 */
export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '25mb' }));
  app.use(supabaseSessionMiddleware);

  // Public gallery endpoint backed by Supabase
  app.get('/api/gallery', async (_req: Request, res: Response) => {
    try {
      if (!isSupabaseAdminConfigured()) {
        res.status(503).json({ error: 'Supabase is not configured.' });
        return;
      }
      await ensureGallerySeededInSupabase();
      const supabaseAdmin = createAdminClient();
      const { data, error } = await supabaseAdmin
        .from('gallery')
        .select('*');

      if (error) {
        res.status(500).json({ error: 'Unable to load gallery.' });
        return;
      }

      const gallery = sortGalleryRows((data ?? []) as GalleryRecord[]);
      res.json({ gallery });
    } catch {
      res.status(500).json({ error: 'Unable to load gallery.' });
    }
  });

  // Public booking submission backed by Supabase (always saved as PENDING)
  app.post('/api/bookings', async (req: Request, res: Response) => {
    try {
      if (!checkRateLimit('booking-create', req.ip || 'local', 20, 10 * 60 * 1000)) {
        res.status(429).json({ error: 'Too many booking requests. Please wait a few minutes.' });
        return;
      }
      if (!isSupabaseAdminConfigured()) {
        res.status(503).json({ error: 'Booking database is not configured yet.' });
        return;
      }

      const customer_name = sanitizeText(req.body?.customer_name, 120);
      const whatsapp_number = sanitizeText(req.body?.whatsapp_number, 32);
      const event_type = sanitizeText(req.body?.event_type, 80) || 'Bridal Mehendi';
      const event_date = sanitizeText(req.body?.event_date, 30);
      const event_location = sanitizeText(req.body?.event_location, 200) || 'To be confirmed';
      const preferred_design = sanitizeText(req.body?.preferred_design, 160) || 'Open to recommendation';
      const additional_requirements = sanitizeText(req.body?.additional_requirements, 800);

      if (!customer_name || !whatsapp_number || !event_date) {
        res.status(400).json({ error: 'Full name, WhatsApp number, and event date are required.' });
        return;
      }
      if (!DATE_REGEX.test(event_date)) {
        res.status(400).json({ error: 'Please select a valid event date.' });
        return;
      }
      if (normalizePhoneTail(whatsapp_number).length < 7) {
        res.status(400).json({ error: 'Please provide a valid WhatsApp number.' });
        return;
      }

      const supabaseAdmin = createAdminClient();
      let inserted: SupabaseBookingRow | null = null;

      for (let attempt = 0; attempt < 5; attempt++) {
        const booking_id = await generateNextBookingId();
        const { data, error } = await supabaseAdmin
          .from('bookings')
          .insert({
            booking_id,
            customer_name,
            whatsapp_number,
            event_type,
            event_date,
            event_location,
            preferred_design,
            additional_requirements,
            status: 'PENDING',
          })
          .select('*')
          .single();

        if (!error && data) {
          inserted = data as SupabaseBookingRow;
          break;
        }
        if (error?.code !== '23505') {
          res.status(500).json({ error: 'Unable to save booking request.' });
          return;
        }
      }

      if (!inserted) {
        res.status(500).json({ error: 'Unable to generate a booking ID. Please try again.' });
        return;
      }

      res.status(201).json({
        id: inserted.booking_id,
        status: inserted.status,
        customer_name: inserted.customer_name,
        event_type: inserted.event_type,
        event_date: inserted.event_date,
        created_at: inserted.created_at,
      });
    } catch {
      res.status(500).json({ error: 'Unable to save booking request.' });
    }
  });

  // Public single-booking status lookup verified by Booking ID + WhatsApp number
  app.post('/api/bookings/status', async (req: Request, res: Response) => {
    try {
      if (!checkRateLimit('booking-status', req.ip || 'local', 25, 5 * 60 * 1000)) {
        res.status(429).json({ error: 'Too many status checks. Please wait a few minutes.' });
        return;
      }
      if (!isSupabaseAdminConfigured()) {
        res.status(503).json({ error: 'Booking database is not configured yet.' });
        return;
      }

      const bookingId = sanitizeText(req.body?.bookingId, 40).toUpperCase();
      const phoneInput = sanitizeText(req.body?.whatsappNumber, 32);
      const phoneTail = normalizePhoneTail(phoneInput);

      if (!bookingId || phoneTail.length < 7) {
        res.status(400).json({ error: 'Please enter both your Booking ID and WhatsApp number.' });
        return;
      }

      const supabaseAdmin = createAdminClient();
      const { data, error } = await supabaseAdmin
        .from('bookings')
        .select('booking_id, status, customer_name, whatsapp_number, event_type, event_date, event_location, preferred_design, updated_at')
        .eq('booking_id', bookingId)
        .maybeSingle();

      if (error) {
        res.status(500).json({ error: 'Unable to verify booking status.' });
        return;
      }

      if (!data || !safeCompareStrings(normalizePhoneTail(data.whatsapp_number), phoneTail)) {
        res.status(404).json({ error: 'No booking found matching that Booking ID and WhatsApp number.' });
        return;
      }

      res.json({
        booking: {
          id: data.booking_id,
          status: data.status,
          customer_name: data.customer_name,
          event_type: data.event_type,
          event_date: data.event_date,
          event_location: data.event_location,
          preferred_design: data.preferred_design,
          updated_at: data.updated_at,
        },
      });
    } catch {
      res.status(500).json({ error: 'Unable to verify booking status.' });
    }
  });

  // Admin auth endpoints backed by Supabase Auth + public.admins allowlist
  app.get('/api/admin/auth/state', (_req: Request, res: Response) => {
    const ready = isServerSupabaseConfigured() && isSupabaseAdminConfigured();
    res.json({
      configured: ready,
      needsSetup: false,
      envManaged: true,
    });
  });

  app.post('/api/admin/auth/setup', (_req: Request, res: Response) => {
    res.status(403).json({
      error: 'Admin accounts are managed in Supabase Authentication and the public.admins table.',
    });
  });

  app.post('/api/admin/auth/login', async (req: Request, res: Response) => {
    if (!checkRateLimit('admin-login', req.ip || 'local', 15, 5 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes.' });
      return;
    }
    if (!isServerSupabaseConfigured() || !isSupabaseAdminConfigured()) {
      res.status(503).json({ error: 'Supabase is not configured on the server.' });
      return;
    }

    try {
      const email = sanitizeText(req.body?.email, 160).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      if (!email || !password) {
        res.status(400).json({ error: 'Email and password are required.' });
        return;
      }

      const supabase = createClient(req, res);
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });

      if (error || !data.user || !data.session) {
        res.status(401).json({ error: 'Invalid admin email or password.' });
        return;
      }

      const allowed = await isAdminUser(data.user.id);
      if (!allowed) {
        await supabase.auth.signOut();
        res.status(403).json({ error: 'This account is not authorized for the admin panel.' });
        return;
      }

      res.json({
        token: data.session.access_token,
        email: data.user.email || email,
      });
    } catch {
      res.status(500).json({ error: 'Unable to sign in.' });
    }
  });

  app.post('/api/admin/auth/logout', async (req: Request, res: Response) => {
    try {
      if (isServerSupabaseConfigured()) {
        const supabase = createClient(req, res);
        await supabase.auth.signOut();
      }
    } catch {
      // Always respond ok on logout
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/auth/me', requireAdmin, (req: AuthedRequest, res: Response) => {
    res.json({ email: req.adminEmail });
  });

  // Update the currently signed-in admin's email and/or password (requires current password)
  app.post('/api/admin/auth/account', requireAdmin, async (req: AuthedRequest, res: Response) => {
    if (!checkRateLimit('admin-account-update', req.ip || 'local', 10, 5 * 60 * 1000)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes.' });
      return;
    }

    try {
      const currentEmail = (req.adminEmail || '').trim().toLowerCase();
      const userId = req.adminUserId || '';
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newEmailRaw = sanitizeText(req.body?.newEmail, 160).toLowerCase();
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (!currentPassword) {
        res.status(400).json({ error: 'Please enter your current password to confirm changes.' });
        return;
      }

      const changingEmail = Boolean(newEmailRaw && newEmailRaw !== currentEmail);
      const changingPassword = Boolean(newPassword);

      if (!changingEmail && !changingPassword) {
        res.status(400).json({ error: 'Enter a new email address or a new password to update.' });
        return;
      }

      if (changingEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(newEmailRaw)) {
        res.status(400).json({ error: 'Please enter a valid email address (for example, name@gmail.com).' });
        return;
      }

      if (changingPassword && newPassword.length < 8) {
        res.status(400).json({ error: 'New password must be at least 8 characters long.' });
        return;
      }

      // Verify the caller knows the current password before allowing credential changes
      const supabase = createClient(req, res);
      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: currentEmail,
        password: currentPassword,
      });

      if (verifyError) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      const supabaseAdmin = createAdminClient();
      const updatePayload: { email?: string; email_confirm?: boolean; password?: string } = {};
      if (changingEmail) {
        updatePayload.email = newEmailRaw;
        updatePayload.email_confirm = true;
      }
      if (changingPassword) {
        updatePayload.password = newPassword;
      }

      const { data: updatedUser, error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
        userId,
        updatePayload
      );

      if (updateError || !updatedUser?.user) {
        res.status(400).json({
          error: updateError?.message || 'Could not update admin account details.',
        });
        return;
      }

      const finalEmail = updatedUser.user.email || (changingEmail ? newEmailRaw : currentEmail);

      if (changingEmail) {
        await supabaseAdmin
          .from('admins')
          .update({ email: finalEmail })
          .eq('user_id', userId);
      }

      // Refresh session token cleanly when credentials change
      let nextToken: string | undefined;
      const reLogin = await supabase.auth.signInWithPassword({
        email: finalEmail,
        password: changingPassword ? newPassword : currentPassword,
      });
      if (reLogin.data?.session?.access_token) {
        nextToken = reLogin.data.session.access_token;
      }

      res.json({
        ok: true,
        email: finalEmail,
        token: nextToken,
        message: 'Admin login details updated successfully.',
      });
    } catch {
      res.status(500).json({ error: 'Unable to update admin login details.' });
    }
  });

  // Protected admin bookings management
  app.get('/api/admin/bookings', requireAdmin, async (req: Request, res: Response) => {
    try {
      const statusFilter = sanitizeText(req.query['status'], 20).toUpperCase();
      const search = sanitizeText(req.query['search'], 120).toLowerCase();
      const dateFilter = sanitizeText(req.query['date'], 30);

      const supabaseAdmin = createAdminClient();
      const { data, error } = await supabaseAdmin
        .from('bookings')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        res.status(500).json({ error: 'Unable to fetch bookings.' });
        return;
      }

      const all = ((data ?? []) as SupabaseBookingRow[]).map(mapBookingRow);
      const counts = {
        total: all.length,
        pending: all.filter((b) => b.status === 'PENDING').length,
        confirmed: all.filter((b) => b.status === 'CONFIRMED').length,
        cancelled: all.filter((b) => b.status === 'CANCELLED').length,
      };

      let list = all;
      if (statusFilter && VALID_STATUSES.includes(statusFilter as BookingStatus)) {
        list = list.filter((b) => b.status === statusFilter);
      }
      if (search) {
        list = list.filter(
          (b) =>
            b.customer_name.toLowerCase().includes(search) ||
            b.whatsapp_number.toLowerCase().includes(search) ||
            b.id.toLowerCase().includes(search)
        );
      }
      if (dateFilter && DATE_REGEX.test(dateFilter)) {
        list = list.filter((b) => b.event_date === dateFilter);
      }

      res.json({ counts, bookings: list });
    } catch {
      res.status(500).json({ error: 'Unable to fetch bookings.' });
    }
  });

  app.patch('/api/admin/bookings/:id/status', requireAdmin, async (req: Request, res: Response) => {
    try {
      const bookingId = sanitizeText(req.params.id, 40).toUpperCase();
      const nextStatus = sanitizeText(req.body?.status, 20).toUpperCase() as BookingStatus;
      if (!VALID_STATUSES.includes(nextStatus)) {
        res.status(400).json({ error: 'Invalid booking status.' });
        return;
      }

      const supabaseAdmin = createAdminClient();
      const { data, error } = await supabaseAdmin
        .from('bookings')
        .update({
          status: nextStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('booking_id', bookingId)
        .select('*')
        .maybeSingle();

      if (error) {
        res.status(500).json({ error: 'Unable to update booking status.' });
        return;
      }
      if (!data) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }

      res.json({ booking: mapBookingRow(data as SupabaseBookingRow) });
    } catch {
      res.status(500).json({ error: 'Unable to update booking status.' });
    }
  });

  // Protected admin gallery management backed by Supabase table + Storage bucket
  app.get('/api/admin/gallery', requireAdmin, async (_req: Request, res: Response) => {
    try {
      await ensureGallerySeededInSupabase();
      const supabaseAdmin = createAdminClient();
      const { data, error } = await supabaseAdmin
        .from('gallery')
        .select('*');

      if (error) {
        res.status(500).json({ error: 'Unable to fetch gallery.' });
        return;
      }

      res.json({ gallery: sortGalleryRows((data ?? []) as GalleryRecord[]) });
    } catch {
      res.status(500).json({ error: 'Unable to fetch gallery.' });
    }
  });

  app.post('/api/admin/gallery', requireAdmin, async (req: Request, res: Response) => {
    try {
      const items = Array.isArray(req.body?.items) ? req.body.items : [];
      if (items.length === 0 || items.length > 10) {
        res.status(400).json({ error: 'Please upload between 1 and 10 images at a time.' });
        return;
      }

      const supabaseAdmin = createAdminClient();
      const created: GalleryRecord[] = [];

      for (const raw of items) {
        const image_name = sanitizeText(raw?.image_name, 120).toUpperCase();
        const category = sanitizeText(raw?.category, 60);
        const description = sanitizeText(raw?.description, 500);
        const dataUrl = typeof raw?.dataUrl === 'string' ? raw.dataUrl : '';

        if (!image_name || !dataUrl) {
          res.status(400).json({ error: 'Every image must have a name and image file.' });
          return;
        }
        const safeCategory = (VALID_CATEGORIES as readonly string[]).includes(category)
          ? category
          : 'Bridal Mehendi';

        const { publicUrl, objectPath } = await uploadImageToSupabaseStorage(dataUrl);

        const { data, error } = await supabaseAdmin
          .from('gallery')
          .insert({
            seed_key: null,
            image_name,
            image_url: publicUrl,
            back_url: publicUrl,
            category: safeCategory,
            tags: mapCategoryToTags(safeCategory),
            description: description || 'Handcrafted Mehendi design by Saniya Mehendi Art.',
            zoom: 1.04,
            x: 0,
            y: 0,
            back_zoom: 1.85,
            back_x: 0,
            back_y: 0,
            is_uploaded: true,
          })
          .select('*')
          .single();

        if (error || !data) {
          await supabaseAdmin.storage.from(GALLERY_STORAGE_BUCKET).remove([objectPath]);
          res.status(500).json({ error: 'Could not save uploaded design details to Supabase.' });
          return;
        }

        created.push(data as GalleryRecord);
      }

      res.status(201).json({ created });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to upload image.';
      res.status(400).json({ error: msg });
    }
  });

  app.patch('/api/admin/gallery/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 60);
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid gallery item ID.' });
        return;
      }

      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (typeof req.body?.image_name === 'string') {
        const name = sanitizeText(req.body.image_name, 120).toUpperCase();
        if (name) updates['image_name'] = name;
      }
      if (typeof req.body?.category === 'string') {
        const cat = sanitizeText(req.body.category, 60);
        if ((VALID_CATEGORIES as readonly string[]).includes(cat)) {
          updates['category'] = cat;
          updates['tags'] = mapCategoryToTags(cat);
        }
      }
      if (typeof req.body?.description === 'string') {
        updates['description'] = sanitizeText(req.body.description, 500);
      }

      const supabaseAdmin = createAdminClient();
      const { data, error } = await supabaseAdmin
        .from('gallery')
        .update(updates)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      if (error) {
        res.status(500).json({ error: 'Unable to update gallery item.' });
        return;
      }
      if (!data) {
        res.status(404).json({ error: 'Gallery item not found.' });
        return;
      }

      res.json({ item: data as GalleryRecord });
    } catch {
      res.status(500).json({ error: 'Unable to update gallery item.' });
    }
  });

  app.delete('/api/admin/gallery/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const id = sanitizeText(req.params.id, 60);
      if (!UUID_REGEX.test(id)) {
        res.status(400).json({ error: 'Invalid gallery item ID.' });
        return;
      }

      const supabaseAdmin = createAdminClient();
      const { data: removed, error } = await supabaseAdmin
        .from('gallery')
        .delete()
        .eq('id', id)
        .select('id, image_url, is_uploaded')
        .maybeSingle();

      if (error) {
        res.status(500).json({ error: 'Unable to delete gallery item.' });
        return;
      }
      if (!removed) {
        res.status(404).json({ error: 'Gallery item not found.' });
        return;
      }

      if (removed.is_uploaded && typeof removed.image_url === 'string') {
        const objectPath = extractStoragePathFromPublicUrl(removed.image_url);
        if (objectPath) {
          await supabaseAdmin.storage.from(GALLERY_STORAGE_BUCKET).remove([objectPath]);
        }
      }

      res.json({ ok: true, id: removed.id });
    } catch {
      res.status(500).json({ error: 'Unable to delete gallery item.' });
    }
  });

  return app;
}
