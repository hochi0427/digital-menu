import source from './menu-assets.json'
import { getIngredientTags } from './menu-filters'
const images = import.meta.glob('../assets/images/menu/thumbnails/*.jpg', { eager: true, import: 'default' })
export const dishThumbnail = id => images[`../assets/images/menu/thumbnails/${id}.jpg`]
const recommendedDishes = new Set(['chicken-dumplings', 'pork-chop-fried-rice', 'chocolate-and-mochi-xiao-long-bao'])
const groups = [
  { id: 'dumplings', name: 'Dumplings', description: 'Hand-folded, steamed & pan-fried', dishes: [['chicken-dumplings',10],['kurobuta-pork-xiao-long-bao',12],['shrimp-and-kurobuta-pork-dumplings',11],['vegan-dumplings',10],['cod-dumplings',12],['shrimp-and-kurobuta-pork-shao-mai',13]] },
  { id: 'small-plates', name: 'Small plates', description: 'Little plates. Plenty to share.', dishes: [['cucumber-salad',7],['seaweed-and-beancurd-salad',7],['soy-noodle-salad',7],['wood-ear-mushrooms',8],['sweet-and-sour-pork-baby-back-ribs',12],['hot-and-sour-soup-pork',9]] },
  { id: 'rice-noodles', name: 'Rice & noodles', description: 'Comfort in every bowl', dishes: [['chicken-fried-rice',15],['shrimp-fried-rice',17],['pork-chop-fried-rice',18],['noodles-with-sesame-sauce',12],['noodles-with-spicy-sauce',12],['braised-beef-noodle-soup',19]] },
  { id: 'house-specials', name: 'House specials', description: 'Favorites from our kitchen', dishes: [['shrimp-and-kurobuta-pork-pot-stickers',15],['truffle-and-kurobuta-pork-xiao-long-bao',24],['black-pepper-beef-tenderloin',25],['shrimp-and-kurobuta-pork-spicy-wontons',14],['string-beans-with-garlic',12],['bok-choy-with-scallion-infused-oil',11]] },
  { id: 'desserts', name: 'Desserts', description: 'A little something sweet', dishes: [['chocolate-and-mochi-xiao-long-bao',12],['red-bean-and-mochi-xiao-long-bao',10],['sweet-taro-xiao-long-bao',10],['sesame-and-mochi-xiao-long-bao',10],['chocolate-buns',8],['shaved-snow-with-fresh-mango',13]] },
  { id: 'drinks', name: 'Drinks', description: 'Freshly brewed. Perfectly refreshing.', dishes: [['milk-teas',6],['matcha-jasmine-latte',7],['iced-black-teas',5],['iced-green-teas',5],['honey-lemonade',6],['fresh-squeezed-orange-juice',7]] },
]
// Sample USD prices for this UX prototype only. Original sourced data remains unchanged.
export const categories = groups.map(({ dishes, ...category }) => ({ ...category, items: dishes.map(([id, price]) => {
  const dish = source.items.find(item => item.id === id)
  if (!dish) throw new Error(`Missing menu dish: ${id}`)
  return { ...dish, price, currency: 'USD', recommended: recommendedDishes.has(id), ingredientTags: getIngredientTags(id), image: dishThumbnail(id) }
}) }))
export const menuItems = categories.flatMap(category => category.items)
export { formatMenuPrice as money } from './menuCurrency'
