// npm run seed [-- --whatsapp 8801XXXXXXXXX --phone ... --email ... --no-images]
// Add --sample-enquiries to fill an empty inbox with made-up enquiries for a demonstration.
// Creates the demo homepage, settings and photos. Never overwrites existing content.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { loadConfig, ROOT } from '../src/config.js';
import { openDatabase } from '../src/db.js';
import { addImage } from '../src/images.js';
import { getPageBySlug, writePage } from '../src/pages.js';
import { getSettings, saveSettings } from '../src/settings.js';
import { cleanBody } from '../src/blocks.js';

const HERO = ['hero-foam-bay.jpg', 'Snow foam wash in the detailing bay'];
const SERVICES = [
  ['service-exterior.jpg', 'Exterior foam wash'],
  ['service-interior.jpg', 'Interior detailing'],
  ['service-detailing.jpg', 'Machine polishing'],
];
const GALLERY = [
  ['gallery-snow-foam-suv.jpg', 'SUV covered in snow foam'],
  ['gallery-foam-glass.jpg', 'Foam on glass and mirror'],
  ['gallery-final-dry.jpg', 'Final dry on a white sports car'],
  ['gallery-wheel-rinse.jpg', 'Wheel and tyre foam rinse'],
  ['gallery-machine-polish.jpg', 'Machine polish on the bonnet'],
  ['gallery-wash-tunnel.jpg', 'Car in the wash tunnel'],
];

function homepageBody(hero, services, gallery) {
  const service = (title, description, price, image) => ({ title, description, price, image, whatsapp_message: '' });
  const pack = (name, price, description, features, featured = false) => ({
    name, price, description, features, featured, badge: 'MOST POPULAR', button_label: 'Choose package',
  });
  const quote = (text, customer, detail) => ({ quote: text, customer, detail });
  const block = (type, value) => ({ type, value });

  return [
    block('hero', {
      eyebrow: 'PREMIUM CAR CARE',
      title: 'A cleaner car. A better drive.',
      description: 'Give your vehicle the care it deserves with expert washing, detailing and protection.',
      image: hero,
      primary_label: 'Explore services',
      primary_url: '#services',
      secondary_label: 'Chat on WhatsApp',
    }),
    block('services', {
      eyebrow: 'WHAT WE DO',
      title: 'Care for every detail.',
      intro: 'From a quick refresh to a complete transformation, we make every arrival feel special.',
      services: [
        service('Exterior wash', 'A careful hand wash, wheel clean and streak-free finish.', 'From ৳499', services[0]),
        service('Interior detailing', 'Deep interior cleaning for a fresher, more comfortable drive.', 'From ৳1,499', services[1]),
        service('Full detailing', 'A complete inside-and-out refresh for your vehicle.', 'From ৳2,999', services[2]),
      ],
    }),
    block('pricing', {
      eyebrow: 'SIMPLE, HONEST PRICING',
      title: 'Choose your shine.',
      pdf_label: 'Download price list (PDF)',
      packages: [
        pack('Essential', '৳499', 'A quick, quality refresh.', ['Exterior hand wash', 'Wheel and tyre clean', 'Hand dry']),
        pack('Signature', '৳1,499', 'Our most-loved complete clean.',
          ['Everything in Essential', 'Interior vacuum', 'Dashboard cleaning', 'Glass treatment'], true),
        pack('Ultimate', '৳2,999', 'The full detailing experience.',
          ['Everything in Signature', 'Deep interior detailing', 'Paint finish enhancement', 'Premium protection']),
      ],
    }),
    block('gallery', { eyebrow: 'THE FINISH', title: 'The shine speaks for itself.', images: gallery }),
    block('testimonials', {
      eyebrow: 'KIND WORDS',
      title: 'Drivers who love the difference.',
      items: [
        quote('The attention to detail is excellent. My car looks better than the day I bought it.', 'A happy customer', 'Signature package'),
        quote('Friendly team, professional service and a fantastic finish.', 'Returning customer', 'Full detailing'),
        quote('Booked on WhatsApp in two minutes. The interior smells and looks brand new.', 'Weekly regular', 'Interior detailing'),
      ],
    }),
    block('cta', {
      eyebrow: 'YOUR NEXT DRIVE STARTS HERE',
      title: 'Ready to bring back the showroom shine?',
      body: 'Talk to our team and find the right care for your car.',
      button_label: 'Get in touch',
      button_url: '#contact',
    }),
    block('contact', {
      eyebrow: "LET'S GET YOU GLEAMING",
      title: 'Tell us what your car needs.',
      body: 'Send a quick request and our team will get back to you.',
      whatsapp_label: 'Prefer WhatsApp? Chat now',
      submit_label: 'Send enquiry',
    }),
  ];
}

function addSampleEnquiries(db) {
  if (db.prepare('SELECT 1 FROM enquiries').get()) {
    console.log('The inbox is not empty; no sample enquiries added.');
    return;
  }
  const people = ['Rahim', 'Nadia', 'Tanvir', 'Farah', 'Imran', 'Sadia', 'Arif', 'Mitu'];
  const wants = ['Exterior wash', 'Interior detailing', 'Full detailing'];
  const insert = db.prepare('INSERT INTO enquiries (name, phone, email, service, message, created_at) VALUES (?,?,?,?,?,?)');
  const perDay = [1, 2, 0, 3, 1, 2, 4, 1, 3, 2, 5, 3, 4, 2]; // oldest day first
  let n = 0;
  perDay.forEach((count, day) => {
    for (let i = 0; i < count; i += 1, n += 1) {
      const when = new Date(Date.now() - (perDay.length - 1 - day) * 86_400_000 - i * 60_000);
      insert.run(`${people[n % people.length]} (sample)`, `+880 1700 0000${String(n).padStart(2, '0')}`, '', wants[n % 3],
        'Sample enquiry for demonstration.', when.toISOString());
    }
  });
  console.log(`Added ${n} sample enquiries, each marked "(sample)".`);
}

export async function seed(db, config, options = {}) {
  if (!getPageBySlug(db, '')) {
    let hero = null;
    let services = [null, null, null];
    let gallery = [];
    if (!options.noImages) {
      const load = async ([file, title]) => {
        const existing = db.prepare('SELECT id FROM images WHERE title = ?').get(title);
        if (existing) return existing.id;
        const buffer = await fs.readFile(path.join(ROOT, 'demo-assets', 'carwash', file));
        return addImage(db, config.dataDir, buffer, title);
      };
      hero = await load(HERO);
      services = [];
      for (const spec of SERVICES) services.push(await load(spec));
      for (const spec of GALLERY) gallery.push(await load(spec));
    }
    const { body } = cleanBody(homepageBody(hero, services, gallery));
    writePage(db, { slug: '', title: 'ShineWorks Car Wash', published: true, body });
    console.log('Created the demo homepage.');
  } else {
    console.log('Homepage already exists; leaving its content unchanged.');
  }

  if (options.sampleEnquiries) addSampleEnquiries(db);

  const settings = getSettings(db);
  const link = (label, url) => ({ label, url });
  const menu = [link('Services', '/#services'), link('Packages', '/#packages'), link('Gallery', '/#gallery')];
  if (!db.prepare('SELECT 1 FROM settings').get()) {
    settings.nav_links = [...menu, link('Contact', '/#contact')];
    settings.footer_links = menu;
    settings.address = 'Gulshan Avenue, Dhaka';
  }
  settings.whatsapp_number ||= options.whatsapp ?? '';
  settings.phone ||= options.phone ?? '';
  settings.email ||= options.email ?? '';
  const errors = saveSettings(db, settings);
  if (errors.length) throw new Error(errors.join(' '));
  if (!settings.whatsapp_number) {
    console.log('Tip: no WhatsApp number set, so WhatsApp buttons are hidden. Add one in Admin > Settings.');
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: {
      whatsapp: { type: 'string' }, phone: { type: 'string' }, email: { type: 'string' },
      'no-images': { type: 'boolean' }, 'sample-enquiries': { type: 'boolean' },
    },
  });
  const config = loadConfig();
  await seed(openDatabase(config.dataDir), config, { ...values, noImages: values['no-images'], sampleEnquiries: values['sample-enquiries'] });
}
