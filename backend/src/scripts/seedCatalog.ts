import mongoose from 'mongoose';
import { connectDB } from '../config/db';
import { Category } from '../models/Category';
import { MasterProduct } from '../models/MasterProduct';

async function seedCatalog() {
  await connectDB();

  const categorySeeds = [
    {
      name: 'Grocery & Kirana',
      slug: 'grocery',
      icon: '🛒',
      description: 'Atta, rice, dal, oil, spices & everyday staples',
      sortOrder: 1,
    },
    {
      name: 'Dairy, Bread & Eggs',
      slug: 'dairy-fresh',
      icon: '🥛',
      description: 'Fresh milk, paneer, butter, curd & breakfast essentials',
      sortOrder: 2,
    },
    {
      name: 'Snacks & Beverages',
      slug: 'snacks-beverages',
      icon: '🍿',
      description: 'Chips, biscuits, noodles, tea, coffee & cold drinks',
      sortOrder: 3,
    },
    {
      name: 'Restaurants & Meals',
      slug: 'restaurants',
      icon: '🍛',
      description: 'Freshly cooked North Indian, Kumaoni & fast food',
      sortOrder: 4,
    },
    {
      name: 'Bakeries & Sweets',
      slug: 'bakeries-sweets',
      icon: '🥐',
      description: 'Cakes, pastries, Bal Mithai & festive mithai',
      sortOrder: 5,
    },
    {
      name: 'Personal Care & Home',
      slug: 'personal-care',
      icon: '🧼',
      description: 'Soaps, detergents, cleaning & daily hygiene',
      sortOrder: 6,
    },
    {
      name: 'Stationery & Books',
      slug: 'stationery',
      icon: '📚',
      description: 'Notebooks, pens, school & office supplies',
      sortOrder: 7,
    },
    {
      name: 'Hardware & Electrical',
      slug: 'hardware-home',
      icon: '🔧',
      description: 'Bulbs, batteries, tape, tools & quick home fixes',
      sortOrder: 8,
    },
  ];

  const catMap = new Map<string, mongoose.Types.ObjectId>();
  let catsCreated = 0;

  for (const c of categorySeeds) {
    const existing = await Category.findOne({ slug: c.slug });
    if (existing) {
      catMap.set(c.slug, existing._id as mongoose.Types.ObjectId);
    } else {
      const created = await Category.create({ ...c, isActive: true });
      catMap.set(c.slug, created._id as mongoose.Types.ObjectId);
      catsCreated++;
    }
  }

  const masterSeeds = [
    {
      name: 'Amul Taaza Toned Milk',
      brand: 'Amul',
      barcode: '8901262010016',
      categorySlug: 'dairy-fresh',
      description: 'Fresh pasteurized toned milk pouch',
      defaultUnit: '500 ml',
      defaultVariants: [
        { label: '500 ml', mrpPaise: 2700 },
        { label: '1 L', mrpPaise: 5400 },
      ],
      tags: ['milk', 'dairy', 'amul'],
    },
    {
      name: 'Amul Gold Full Cream Milk',
      brand: 'Amul',
      barcode: '8901262010023',
      categorySlug: 'dairy-fresh',
      description: 'Rich full cream milk pouch',
      defaultUnit: '500 ml',
      defaultVariants: [
        { label: '500 ml', mrpPaise: 3300 },
        { label: '1 L', mrpPaise: 6600 },
      ],
      tags: ['milk', 'dairy', 'amul'],
    },
    {
      name: 'Amul Pasteurised Butter',
      brand: 'Amul',
      barcode: '8901262150125',
      categorySlug: 'dairy-fresh',
      description: 'Classic salted table butter',
      defaultUnit: '100 g',
      defaultVariants: [
        { label: '100 g', mrpPaise: 5800 },
        { label: '500 g', mrpPaise: 27500 },
      ],
      tags: ['butter', 'dairy'],
    },
    {
      name: 'Mother Dairy Fresh Paneer',
      brand: 'Mother Dairy',
      barcode: '8901648001012',
      categorySlug: 'dairy-fresh',
      description: 'Soft malai paneer block',
      defaultUnit: '200 g',
      defaultVariants: [{ label: '200 g', mrpPaise: 9000 }],
      tags: ['paneer', 'dairy'],
    },
    {
      name: 'Tata Salt Vacuum Evaporated',
      brand: 'Tata',
      barcode: '8904043901015',
      categorySlug: 'grocery',
      description: 'Iodized cooking salt',
      defaultUnit: '1 kg',
      defaultVariants: [{ label: '1 kg', mrpPaise: 2800 }],
      tags: ['salt', 'staples'],
    },
    {
      name: 'Aashirvaad Shudh Chakki Atta',
      brand: 'ITC',
      barcode: '8901725121105',
      categorySlug: 'grocery',
      description: '100% whole wheat chakki atta',
      defaultUnit: '5 kg',
      defaultVariants: [
        { label: '5 kg', mrpPaise: 24500 },
        { label: '10 kg', mrpPaise: 47500 },
      ],
      tags: ['atta', 'flour', 'staples'],
    },
    {
      name: 'Fortune Sunlite Refined Sunflower Oil',
      brand: 'Fortune',
      barcode: '8901317500119',
      categorySlug: 'grocery',
      description: 'Light & healthy cooking oil pouch',
      defaultUnit: '1 L',
      defaultVariants: [{ label: '1 L', mrpPaise: 14500 }],
      tags: ['oil', 'cooking'],
    },
    {
      name: 'India Gate Basmati Rice Classic',
      brand: 'India Gate',
      barcode: '8901480010118',
      categorySlug: 'grocery',
      description: 'Aged long-grain basmati rice',
      defaultUnit: '1 kg',
      defaultVariants: [
        { label: '1 kg', mrpPaise: 18500 },
        { label: '5 kg', mrpPaise: 89000 },
      ],
      tags: ['rice', 'basmati', 'staples'],
    },
    {
      name: 'Tata Sampann Unpolished Toor Dal',
      brand: 'Tata Sampann',
      barcode: '8904043902111',
      categorySlug: 'grocery',
      description: 'Protein-rich unpolished arhar dal',
      defaultUnit: '1 kg',
      defaultVariants: [{ label: '1 kg', mrpPaise: 19500 }],
      tags: ['dal', 'pulses', 'staples'],
    },
    {
      name: 'Maggi 2-Minute Masala Noodles',
      brand: 'Nestle',
      barcode: '8901058000290',
      categorySlug: 'snacks-beverages',
      description: 'Classic masala instant noodles',
      defaultUnit: '70 g',
      defaultVariants: [
        { label: '70 g (Single)', mrpPaise: 1400 },
        { label: '280 g (4-Pack)', mrpPaise: 5600 },
      ],
      tags: ['maggi', 'noodles', 'snacks'],
    },
    {
      name: 'Tata Tea Gold',
      brand: 'Tata',
      barcode: '8901052010226',
      categorySlug: 'snacks-beverages',
      description: 'Assam CTC with gently rolled aromatic leaves',
      defaultUnit: '250 g',
      defaultVariants: [
        { label: '250 g', mrpPaise: 16500 },
        { label: '500 g', mrpPaise: 32000 },
      ],
      tags: ['tea', 'chai', 'beverages'],
    },
    {
      name: 'Nescafe Classic Instant Coffee',
      brand: 'Nescafe',
      barcode: '8901058861013',
      categorySlug: 'snacks-beverages',
      description: '100% pure instant coffee jar',
      defaultUnit: '45 g',
      defaultVariants: [{ label: '45 g', mrpPaise: 17500 }],
      tags: ['coffee', 'beverages'],
    },
    {
      name: 'Parle-G Original Gluco Biscuits',
      brand: 'Parle',
      barcode: '8901719101014',
      categorySlug: 'snacks-beverages',
      description: 'Classic tea-time glucose biscuits',
      defaultUnit: '250 g',
      defaultVariants: [
        { label: '80 g', mrpPaise: 1000 },
        { label: '250 g', mrpPaise: 2500 },
      ],
      tags: ['biscuits', 'snacks'],
    },
    {
      name: 'Britannia Good Day Cashew Cookies',
      brand: 'Britannia',
      barcode: '8901063010116',
      categorySlug: 'snacks-beverages',
      description: 'Crispy butter & cashew cookies',
      defaultUnit: '100 g',
      defaultVariants: [{ label: '100 g', mrpPaise: 2500 }],
      tags: ['cookies', 'biscuits'],
    },
    {
      name: "Lay's Classic Salted Potato Chips",
      brand: "Lay's",
      barcode: '8901491101837',
      categorySlug: 'snacks-beverages',
      description: 'Crispy salted potato chips',
      defaultUnit: '50 g',
      defaultVariants: [{ label: '50 g', mrpPaise: 2000 }],
      tags: ['chips', 'snacks'],
    },
    {
      name: 'Coca-Cola Soft Drink',
      brand: 'Coca-Cola',
      barcode: '5449000000996',
      categorySlug: 'snacks-beverages',
      description: 'Chilled sparkling cola bottle',
      defaultUnit: '750 ml',
      defaultVariants: [
        { label: '750 ml', mrpPaise: 4000 },
        { label: '2 L', mrpPaise: 9500 },
      ],
      tags: ['cold drink', 'cola', 'beverages'],
    },
    {
      name: 'Bisleri Mineral Water',
      brand: 'Bisleri',
      barcode: '8906017290018',
      categorySlug: 'snacks-beverages',
      description: 'Packaged drinking water',
      defaultUnit: '1 L',
      defaultVariants: [
        { label: '1 L', mrpPaise: 2000 },
        { label: '5 L', mrpPaise: 7000 },
      ],
      tags: ['water', 'travel'],
    },
    {
      name: 'Surf Excel Easy Wash Detergent',
      brand: 'Surf Excel',
      barcode: '8901030702112',
      categorySlug: 'personal-care',
      description: 'Stain-removal laundry detergent powder',
      defaultUnit: '1 kg',
      defaultVariants: [{ label: '1 kg', mrpPaise: 14200 }],
      tags: ['detergent', 'laundry', 'home'],
    },
    {
      name: 'Dettol Original Germ Protection Soap',
      brand: 'Dettol',
      barcode: '8901396321019',
      categorySlug: 'personal-care',
      description: 'Antibacterial bathing soap multipack',
      defaultUnit: '4 x 125 g',
      defaultVariants: [{ label: '4 x 125 g', mrpPaise: 19500 }],
      tags: ['soap', 'hygiene'],
    },
    {
      name: 'Kumaoni Bal Mithai',
      brand: 'Pahadi Heritage',
      barcode: '8909000100011',
      categorySlug: 'bakeries-sweets',
      description: 'Roasted khoya fudge coated with white sugar balls',
      defaultUnit: '250 g',
      defaultVariants: [
        { label: '250 g', mrpPaise: 16000 },
        { label: '500 g', mrpPaise: 31000 },
        { label: '1 kg', mrpPaise: 60000 },
      ],
      tags: ['sweets', 'uttarakhand', 'mithai'],
    },
    {
      name: 'Fresh Chocolate Truffle Cake',
      brand: 'TownBake',
      barcode: '8909000100028',
      categorySlug: 'bakeries-sweets',
      description: 'Rich eggless dark chocolate layered cake',
      defaultUnit: '500 g',
      defaultVariants: [
        { label: '500 g', mrpPaise: 45000 },
        { label: '1 kg', mrpPaise: 85000 },
      ],
      tags: ['cake', 'bakery'],
    },
    {
      name: 'Paneer Butter Masala',
      brand: 'Kitchen Special',
      categorySlug: 'restaurants',
      description: 'Cottage cheese cubes simmered in rich creamy tomato gravy',
      defaultUnit: 'Full Plate',
      defaultVariants: [
        { label: 'Half Plate', mrpPaise: 15000 },
        { label: 'Full Plate', mrpPaise: 26000 },
      ],
      tags: ['paneer', 'dinner', 'curry'],
    },
    {
      name: 'Garlic Butter Naan',
      brand: 'Kitchen Special',
      categorySlug: 'restaurants',
      description: 'Tandoori flatbread brushed with garlic butter',
      defaultUnit: '1 pc',
      defaultVariants: [
        { label: '1 pc', mrpPaise: 5500 },
        { label: '2 pcs', mrpPaise: 10500 },
      ],
      tags: ['naan', 'roti', 'dinner'],
    },
    {
      name: 'Classmate Spiral Notebook A4',
      brand: 'ITC Classmate',
      barcode: '8902519001122',
      categorySlug: 'stationery',
      description: '180 pages ruled A4 notebook',
      defaultUnit: '180 Pages',
      defaultVariants: [{ label: '180 Pages', mrpPaise: 8500 }],
      tags: ['notebook', 'stationery'],
    },
  ];

  let masterCreated = 0;
  for (const item of masterSeeds) {
    const categoryId = catMap.get(item.categorySlug);
    if (!categoryId) continue;

    const existing = item.barcode
      ? await MasterProduct.findOne({ barcode: item.barcode })
      : await MasterProduct.findOne({ name: item.name, brand: item.brand });

    if (!existing) {
      await MasterProduct.create({
        name: item.name,
        brand: item.brand,
        barcode: item.barcode,
        categoryId,
        description: item.description,
        defaultUnit: item.defaultUnit,
        defaultVariants: item.defaultVariants,
        tags: item.tags,
        isActive: true,
      });
      masterCreated++;
    }
  }

  const [totalCategories, totalMaster] = await Promise.all([
    Category.countDocuments(),
    MasterProduct.countDocuments(),
  ]);

  console.log(
    `[Catalog Seed] Inserted ${catsCreated} categories (total: ${totalCategories}) and ${masterCreated} Master Catalog SKUs (total: ${totalMaster}). Existing users, cities, and stores untouched.`
  );

  await mongoose.disconnect();
}

seedCatalog().catch((err) => {
  console.error('[Catalog Seed Error]', err);
  process.exit(1);
});
