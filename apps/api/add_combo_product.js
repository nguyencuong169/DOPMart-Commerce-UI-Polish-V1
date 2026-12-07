const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();
(async () => {
  const existing = await db.product.findFirst({
    where: { name: { contains: 'Bò Húc', mode: 'insensitive' } },
  });
  if (existing) {
    console.log('ALREADY_EXISTS', existing.id);
    await db.$disconnect();
    return;
  }
  const retail = 9000 + 15000; // Red Bull 250ml + Coca-Cola 330ml
  const price = Math.round(retail * 0.85); // 15% off
  await db.$transaction(async (tx) => {
    const newProduct = await tx.product.create({
      data: {
        id: 'p19',
        name: 'Combo Bò Húc & Coca-Cola',
        unit: 'Combo 2 món',
        brand: 'DOP Mart Combo',
        origin: 'Việt Nam',
        shelfLife: '6 tháng kể từ NSX',
        calories: '350 kcal / combo',
        sugar: '45g',
        sodium: '210mg',
        protein: '2.5g',
        category: 'combo',
        artType: 'combo',
        badge: '-15%',
        desc: 'Combo tiết kiệm gồm 1 lon Red Bull 250ml và 1 lon Coca-Cola 330ml, giảm 15% so với mua lẻ.',
        price,
        oldPrice: retail,
        isNew: true,
        isFeatured: true,
        active: true,
      },
    });
    await tx.inventory.create({
      data: { productId: newProduct.id, quantity: 100 },
    });
    await tx.stockMovement.create({
      data: {
        productId: newProduct.id,
        delta: 100,
        reason: 'Tồn kho ban đầu khi tạo sản phẩm bằng script',
        staffId: 'SYSTEM',
      },
    });
    console.log('CREATED', JSON.stringify({
      id: newProduct.id,
      name: newProduct.name,
      price: newProduct.price,
      oldPrice: newProduct.oldPrice,
    }));
    console.log('INVENTORY_AND_MOVEMENT_RECORDED');
  });
  await db.$disconnect();
})();