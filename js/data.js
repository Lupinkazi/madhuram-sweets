/*
 * Catalogue & content data: the single source of truth for every page
 * (menu, homepage, order picker, search, structured data, sitemap script).
 * Source: the five printed Madhuram Sweets & Snacks menu pages. Names are
 * kept as printed. All prices are in Nepalese rupees (Rs.). A size that the
 * menu leaves blank is simply absent: it is never shown or selectable.
 *
 * Category fields:
 *   id, name, tagline, group ("menu" | "extra"), subcategories[] (optional)
 *
 * Product fields:
 *   id            unique slug (letters, numbers, hyphens); also the image file name
 *   name          display name as printed on the menu
 *   category      category id below
 *   subcategory   optional subcategory name inside its category (e.g. "Paratha")
 *   alsoIn        optional other category ids where the same record is listed
 *   description   only text printed on the menu ("" shows nothing)
 *   note          optional printed note shown with the product
 *   price         number (Rs.) for single-price dishes
 *   pricing       sweets only: { "200g", halfKg, kg }; null = not offered
 *   image         path to the photograph, "" until the photo file exists
 *   imagePath     where the photograph must be saved (see assets/images/menu)
 *   altText       alt text for the photograph
 *   featured      true to show on the homepage
 *   available     false hides the product from every active list
 *   displayOrder  position in the menu (set automatically from the order below)
 *   tags          search keywords
 */
window.SweetShop = window.SweetShop || {};

(function () {
  const categories = [
    { id: "sweets", name: "Sweets", tagline: "Priced per 200 g, half kg or kg.", group: "menu" },
    { id: "thali", name: "Thali", tagline: "Additional charges for extra.", group: "menu" },
    { id: "quick-bites", name: "Quick Bites", tagline: "Snacks and fried favourites.", group: "menu" },
    { id: "biryani", name: "Biryani", tagline: "Veg and paneer biryani.", group: "menu" },
    { id: "chaats", name: "Chaats", tagline: "Street-style chaats.", group: "menu" },
    { id: "snacks-breakfast", name: "Snacks & Breakfast", tagline: "Parathas, puri and more.", group: "menu", subcategories: ["Paratha"] },
    { id: "soup", name: "Soup", tagline: "Hot soups.", group: "menu" },
    { id: "burger", name: "Burger", tagline: "Veg and cheese burgers.", group: "menu" },
    { id: "curry", name: "Curry", tagline: "Paneer, dal and vegetable curries.", group: "menu" },
    { id: "south-indian", name: "South Indian", tagline: "Dosa and utthappam.", group: "menu", subcategories: ["Utthappam"] },
    { id: "lassi", name: "Lassi", tagline: "Lassi and chhas.", group: "menu" },
    { id: "beverage", name: "Beverage", tagline: "Hot and cold drinks.", group: "menu" },
    { id: "extra-additional", name: "Extra Additional", tagline: "Add-ons to go with your meal.", group: "extra" },
    { id: "salad", name: "Salad", tagline: "Fresh salads.", group: "menu" }
  ];

  /* Sweet pack sizes in display order: key in `pricing` -> label used in the order list. */
  const SWEET_SIZES = [
    ["200g", "200 g"],
    ["piece", "Per piece"],
    ["halfKg", "Half kg"],
    ["kg", "1 kg"]
  ];
  const SINGLE_UNIT = "Each";

  const slug = (name) => name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

  let order = 0;
  const make = (category, name, extra) => {
    const id = (extra && extra.id) || slug(name);
    return Object.assign({
      id, name, category, subcategory: "", alsoIn: [], description: "", note: "",
      price: null, pricing: null,
      image: `assets/images/menu/${category}/${id}.webp`,
      imagePath: `assets/images/menu/${category}/${id}.webp`,
      altText: `${name}, ${categories.find((c) => c.id === category).name.toLowerCase()} from Madhuram Sweets & Snacks`,
      featured: false, available: true, displayOrder: ++order, tags: []
    }, extra || {});
  };
  const dish = (category, name, price, extra) => make(category, name, Object.assign({ price }, extra || {}));
  const sweet = (name, _200g, halfKg, kg, extra) =>
    make("sweets", name, Object.assign({ pricing: { "200g": _200g, halfKg, kg } }, extra || {}));

  const products = [
    /* A. Sweets */
    sweet("Barfi", 260, 650, 1300, { featured: true, image: "assets/images/Sweets/Barfi.webp" }),
    sweet("Besan Laddu", 300, 750, 1500, { featured: true, image: "assets/images/Sweets/Besan Laddu.webp" }),
    sweet("Brown Peda", 240, 600, 1200, { image: "assets/images/Sweets/Brown Peda.webp" }),
    sweet("Chamcham", 240, 600, 1200, { image: "assets/images/Sweets/Chamcham.webp" }),
    make("sweets", "Chandrakala / Balusai", { pricing: { "piece": 50 }, image: "assets/images/Sweets/Chandrakala_Balusai.webp" }),
    sweet("Dry Fruits Laddu", 440, 1100, 2200, { image: "assets/images/Sweets/Dry Fruits Laddu.webp" }),
    make("sweets", "Dudh Malai", { pricing: { "piece": 90 }, image: "assets/images/Sweets/Dhudh Malai.webp" }),
    sweet("Gud Laddu", 300, 750, 1500, { image: "assets/images/Sweets/Gud Laddu.webp" }),
    sweet("Kaju Katli", 400, 1000, 2000, { featured: true, image: "assets/images/Sweets/Kaju Katli.webp" }),
    sweet("Kala Jamun", 240, 600, 1200, { image: "assets/images/Sweets/Kala Jamun.webp" }),
    make("sweets", "Lalmohan", { pricing: { "piece": 40 }, image: "assets/images/Sweets/Lalmohan.webp" }),
    sweet("Milk Cake / Kalakand", 320, 800, 1600, { image: "assets/images/Sweets/Milk Cake_Kalakand.webp" }),
    sweet("Motichur Laddu", 240, 600, 1200, { image: "assets/images/Sweets/Motichur Laddu.webp" }),
    make("sweets", "Rasbari", { pricing: { "piece": 40 }, image: "assets/images/Sweets/Rasbari.webp" }),
    sweet("Sada Peda", 240, 600, 1200, { image: "assets/images/Sweets/Sada Peda.webp" }),
    /* One canonical Jalebi record: Sweets size pricing, also listed under Quick Bites. */
    make("sweets", "Jalebi", {
      pricing: { "200g": 220, halfKg: 550, kg: 1100 },
      alsoIn: ["quick-bites"],
      image: "assets/images/Sweets/Jalebi.webp",
      altText: "A heaped brass tray of freshly fried jalebi spirals",
      featured: true
    }),

    /* B. Thali */
    dish("thali", "Indian Thali", 350, {
      description: "Rice, Dal Fry, Paneer Curry, 2 pcs Roti, Chhole, Papad, Salad, Achar.",
      note: "Additional charges for extra.", featured: true,
      image: "assets/images/Thali/Indian Thali.webp"
    }),
    dish("thali", "Madhurum Special Thali", 450, {
      description: "Rice, Dal Fry, Paneer Curry, 2 pcs Butter Roti, Chhole, Papad, Salad, Achar, Rasbari/Lal Mohan, Curd.",
      note: "Additional charges for extra.", featured: true,
      image: "assets/images/Thali/Madhuram Special Thali.webp"
    }),

    /* C. Quick Bites (Jalebi is listed from the Sweets record above) */
    dish("quick-bites", "Aaloo Jeera", 150, { image: "assets/images/Quick Bites/Aaloo Jeera.webp" }),
    dish("quick-bites", "Chips Chilly", 180, { image: "assets/images/Quick Bites/chips chilly.webp" }),
    dish("quick-bites", "French Fry", 150, { image: "assets/images/Quick Bites/French fry.webp" }),
    dish("quick-bites", "Paneer Chilly (8 pcs)", 250, { image: "assets/images/Quick Bites/Paneer Chilly (8 pcs).webp" }),
    dish("quick-bites", "Kachori", 40, { image: "assets/images/Quick Bites/Kachori.webp" }),
    dish("quick-bites", "Katti Roll Mix", 200, { image: "assets/images/Quick Bites/Katti Roll Mix.webp" }),
    dish("quick-bites", "Onion Pakoda", 170, { image: "assets/images/Quick Bites/Onion Pakoda.webp" }),
    dish("quick-bites", "Panner Pakoda", 250, { image: "assets/images/Quick Bites/Paneer pakoda.webp" }),
    dish("quick-bites", "Pani Puri (8 pcs)", 100, { image: "assets/images/Quick Bites/Pani Puri (8 pcs).webp" }),
    dish("quick-bites", "Samosa", 35, { featured: true, image: "assets/images/Quick Bites/samosa.webp" }),
    dish("quick-bites", "Sandwitch Veg", 150, { image: "assets/images/Quick Bites/Sandwich Veg.webp" }),
    dish("quick-bites", "Springroll Veg", 200, { image: "assets/images/Quick Bites/Spring Roll Veg.webp" }),
    dish("quick-bites", "Sandwitch Cheese", 200, { image: "assets/images/Quick Bites/Sandwich Cheese.webp" }),
    dish("quick-bites", "Veg Pakoda", 150, { image: "assets/images/Quick Bites/Veg Pakoda.webp" }),

    /* D. Biryani */
    dish("biryani", "Mix Veg Biryani", 350, { image: "assets/images/Biryani/Mix Veg Biryani.webp" }),
    dish("biryani", "Paneer Biryani", 300, { image: "assets/images/Biryani/Paneer Biryani.webp" }),
    dish("biryani", "Veg Biryani", 250, { image: "assets/images/Biryani/Veg biryani.webp" }),
    dish("biryani", "Veg Hydarabadi Biryani", 400, { image: "assets/images/Biryani/Veg Hyderabadi Biryani.webp" }),

    /* E. Chaats */
    dish("chaats", "Aloo Tikki Chaat", 220, { image: "assets/images/Chaats/Aloo Tikki Chaat.webp" }),
    dish("chaats", "Kachori Chaat", 210, { image: "assets/images/Chaats/Kachori Chaat.webp" }),
    dish("chaats", "Madhuram Special Dahi Puri Chaat", 250, { featured: true, image: "assets/images/Chaats/Madhuram Special Dahi Puri Chaat.webp" }),
    dish("chaats", "Mix Chaat", 250, { image: "assets/images/Chaats/Mix Chaat.webp" }),
    dish("chaats", "Papadi Chaat", 210, { image: "assets/images/Chaats/Papdi Chaat.webp" }),
    dish("chaats", "Samosa Chaat", 200, { image: "assets/images/Chaats/Samosa Chaat.webp" }),

    /* F. Snacks & Breakfast */
    dish("snacks-breakfast", "Aloo Paratha", 150, { subcategory: "Paratha", image: "assets/images/Snacks & Breakfast/Aloo Paratha.webp" }),
    dish("snacks-breakfast", "Paneer Paratha", 200, { subcategory: "Paratha", image: "assets/images/Snacks & Breakfast/Paneer Paratha.webp" }),
    dish("snacks-breakfast", "Chhola Bhatore", 240, { image: "assets/images/Snacks & Breakfast/Chhola Bhatore.webp" }),
    dish("snacks-breakfast", "Jeri Puri Tarkari (Puri 4 pcs, Jeri 2 Pcs)", 190, { id: "jeri-puri-tarkari", image: "assets/images/Snacks & Breakfast/Jeri Puri Tarkari.webp" }),
    dish("snacks-breakfast", "Jeri Swari", 180, { image: "assets/images/Snacks & Breakfast/Jeri Swari.webp" }),
    dish("snacks-breakfast", "Puri Tarkari (Puri 4 pcs)", 140, { id: "puri-tarkari", image: "assets/images/Snacks & Breakfast/Puri Tarkari.webp" }),
    dish("snacks-breakfast", "Roti Tarkari", 140, { image: "assets/images/Snacks & Breakfast/Roti Tarkari.webp" }),

    /* G. Soup */
    dish("soup", "Hot & Sour Soup", 220, { image: "assets/images/Soup/Hot & Sour Soup.webp" }),
    dish("soup", "Mix Veg Soup", 150, { image: "assets/images/Soup/Mix Veg Soup.webp" }),
    dish("soup", "Mushroom Soup", 200, { image: "assets/images/Soup/Mushroom Soup.webp" }),
    dish("soup", "Veg Garlic Soup", 200, { image: "assets/images/Soup/Veg Garlic Soup.webp" }),

    /* H. Burgur */
    dish("burger", "Cheese Burger", 250, { image: "assets/images/Burger/Cheese Burger.webp" }),
    dish("burger", "Veg Burger", 150, { image: "assets/images/Burger/Veg burger.webp" }),

    /* I. Curry */
    dish("curry", "Aloo Matar", 220, { image: "assets/images/Curry/Aloo Matar.webp" }),
    dish("curry", "Chana Masala", 220, { image: "assets/images/Curry/Chana Masala.webp" }),
    dish("curry", "Daal Butter Fry", 200, { image: "assets/images/Curry/Daal Butter Fry.webp" }),
    dish("curry", "Daal Tadka", 200, { image: "assets/images/Curry/Daal Tadka.webp" }),
    dish("curry", "Kadai Paneer", 350, { image: "assets/images/Curry/Kadai Paneer.webp" }),
    dish("curry", "Matar Paneer", 300, { image: "assets/images/Curry/Matar Paneer.webp" }),
    dish("curry", "Mix Veg Curry", 250, { image: "assets/images/Curry/Mix Veg Curry.webp" }),
    dish("curry", "Mushroom Masala", 400, { image: "assets/images/Curry/Mushroom Masala.webp" }),
    dish("curry", "Paneer Butter Masala", 350, { featured: true, image: "assets/images/Curry/Paneer Butter Masala.webp" }),
    dish("curry", "Sahi Paneer", 300, { image: "assets/images/Curry/Sahi Paneer.webp" }),

    /* J. South Indian */
    dish("south-indian", "Butter Masala Dosa", 350, { image: "assets/images/South Indian/Butter Masala Dosa.webp" }),
    dish("south-indian", "Masala Dosa", 300, { featured: true, image: "assets/images/South Indian/Masala Dosa.webp" }),
    dish("south-indian", "Paneer Masala Dosa", 370, { image: "assets/images/South Indian/Paneer Masala Dosa.webp" }),
    dish("south-indian", "Paneer Plain Dosa", 300, { image: "assets/images/South Indian/Paneer Plain Dosa.webp" }),
    dish("south-indian", "Plain Dosa", 250, { image: "assets/images/South Indian/Plain Dosa.webp" }),
    dish("south-indian", "Rawa Masala Dosa", 350, { image: "assets/images/South Indian/Rawa Masala dosa.webp" }),
    dish("south-indian", "Rawa Plain Dosa", 300, { image: "assets/images/South Indian/Rawa Plain dosa.webp" }),
    dish("south-indian", "Mix Utthappam", 300, { subcategory: "Utthappam", image: "assets/images/South Indian/Mix Utthappam.webp" }),
    dish("south-indian", "Veg Utthappam", 250, { subcategory: "Utthappam", image: "assets/images/South Indian/Veg Utthappam.webp" }),

    /* K. Lassi */
    dish("lassi", "Banana Lassi", 200, { image: "assets/images/Lassi/Banana Lassi.webp" }),
    dish("lassi", "Chhas", 120, { image: "assets/images/Lassi/Chhas.webp" }),
    dish("lassi", "Plain Lassi", 150, { image: "assets/images/Lassi/Plain Lassi.webp" }),
    dish("lassi", "Kesar Lassi", 220, { image: "assets/images/Lassi/Kesar Lassi.webp" }),
    dish("lassi", "Special Lassi", 250, { image: "assets/images/Lassi/Special Lassi.webp" }),

    /* L. Beverage */
    dish("beverage", "Black Tea", 30, { image: "assets/images/Beverage/Black Tea.webp" }),
    dish("beverage", "Black Coffee", 80, { image: "assets/images/Beverage/Black Coffee.webp" }),
    dish("beverage", "Coke / Fanta / Sprite", 80, { image: "assets/images/Beverage/Coke, Fanta, Sprite.webp" }),
    dish("beverage", "Hot Lemon", 100, { image: "assets/images/Beverage/Hot Lemon.webp" }),
    dish("beverage", "Hot Lemon With Honey", 150, { image: "assets/images/Beverage/Hot Lemon with Honey.webp" }),
    dish("beverage", "Hot Chocolate", 180, { image: "assets/images/Beverage/Hot Chocolate.webp" }),
    dish("beverage", "Lemon Tea", 35, { image: "assets/images/Beverage/Lemon Tea.webp" }),
    dish("beverage", "Milk Coffee", 140, { image: "assets/images/Beverage/Milk Coffee.webp" }),
    dish("beverage", "Milk", 60, { image: "assets/images/Beverage/Milk.webp" }),
    dish("beverage", "Milk Tea", 45, { image: "assets/images/Beverage/Milk Tea.webp" }),
    dish("beverage", "Mint (Mojito)", 120, { image: "assets/images/Beverage/Mint (Mojito).webp" }),
    dish("beverage", "Milk Shake With Icecream", 200, { note: "Vanilla, Strawberry 21st Love.", image: "assets/images/Beverage/Milk Shake With Ice Cream.webp" }),

    /* M. Extra Additional */
    dish("extra-additional", "Bhatore", 70, { image: "assets/images/Extra Additional/Bahtore.webp" }),
    dish("extra-additional", "Chhola", 80, { image: "assets/images/Extra Additional/chhola.webp" }),
    dish("extra-additional", "Puri", 30, { image: "assets/images/Extra Additional/puri.webp" }),
    dish("extra-additional", "Raita", 100, { image: "assets/images/Extra Additional/Raita.webp" }),
    dish("extra-additional", "Rice", 120, { image: "assets/images/Extra Additional/Rice.webp" }),
    dish("extra-additional", "Roti", 30, { image: "assets/images/Extra Additional/Roti.webp" }),
    dish("extra-additional", "Jeera Rice", 150, { image: "assets/images/Extra Additional/Jeera Rice.webp" }),
    dish("extra-additional", "Sambar", 60, { image: "assets/images/Extra Additional/Sambar.webp" }),

    /* N. Salad */
    dish("salad", "Fruit Salad", 250, { image: "assets/images/Salad/Fruit Salad.webp" }),
    dish("salad", "Green Salad", 150, { image: "assets/images/Salad/Green Salad.webp" })
  ];

  /* ---------- Derived fields & integrity checks ---------- */
  const seen = new Set();
  products.forEach((item) => {
    const cat = categories.find((c) => c.id === item.category);
    if (!cat) throw new Error(`product "${item.id}": unknown category "${item.category}"`);
    if (seen.has(item.id)) throw new Error(`duplicate product id "${item.id}"`);
    seen.add(item.id);
    if (item.subcategory && !(cat.subcategories || []).includes(item.subcategory)) throw new Error(`product "${item.id}": unknown subcategory`);
    (item.alsoIn || []).forEach((c) => { if (!categories.some((x) => x.id === c)) throw new Error(`product "${item.id}": unknown alsoIn "${c}"`); });
    const prices = item.pricing ? SWEET_SIZES.map(([k]) => item.pricing[k]).filter((v) => v !== null && v !== undefined) : [item.price];
    if (!prices.length || prices.some((v) => !Number.isFinite(v) || v <= 0)) throw new Error(`product "${item.id}": missing or non-positive price`);
    // Sweets: offered sizes in menu order. Other dishes: one unit.
    item.units = item.pricing ? SWEET_SIZES.filter(([k]) => Number.isFinite(item.pricing[k])).map(([, label]) => label) : [SINGLE_UNIT];
    item.tags = [cat.name, item.subcategory, ...(item.alsoIn || []).map((c) => categories.find((x) => x.id === c).name), ...item.tags].filter(Boolean);
  });

  /* Homepage featured order. Chosen by the site build, not printed on the menu:
     change `featured` above (or this list) to promote other items. */
  const signatureOrder = ["kaju-katli", "jalebi", "besan-laddu", "indian-thali", "madhurum-special-thali", "samosa", "madhuram-special-dahi-puri-chaat", "masala-dosa"];
  signatureOrder.forEach((id) => { if (!seen.has(id)) throw new Error(`signatureOrder: unknown product "${id}"`); });

  /* Gallery: images of the shop, its sweets and its kitchen only. */
  const gallery = [
    { src: "assets/images/Friendly Service.webp", w: 1448, h: 1086, category: "shop", caption: "Friendly service at the Madhuram counter" },
    { src: "assets/images/our story.webp", w: 1122, h: 1402, category: "preparation", caption: "Shaping laddus by hand in our kitchen" },
    { src: "assets/images/Traditional Recipes.webp", w: 2243, h: 701, category: "products", caption: "Traditional recipes and freshly made laddus" },
    { src: "assets/images/careful-preparation.webp", w: 1699, h: 926, category: "preparation", caption: "Slow cooking in small batches" },
    { src: "assets/images/Quality Ingredients.webp", w: 1330, h: 1182, category: "ingredients", caption: "Ghee, gram flour, sugar, milk, cardamom and almonds" }
  ];
  const galleryCategories = [
    { id: "products", name: "Our sweets" },
    { id: "shop", name: "Shop" },
    { id: "preparation", name: "Preparation" },
    { id: "ingredients", name: "Ingredients" }
  ];
  window.SweetShop.data = { categories, products, signatureOrder, gallery, galleryCategories, SWEET_SIZES, SINGLE_UNIT };
})();
