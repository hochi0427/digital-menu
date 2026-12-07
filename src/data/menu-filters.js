export const ingredientFilters = [
 { id: 'pork', label: 'Pork' },
 { id: 'beef', label: 'Beef' },
 { id: 'chicken', label: 'Chicken' },
 { id: 'seafood', label: 'Seafood' },
 { id: 'vege', label: 'Vege' },
 { id: 'rice', label: 'Rice' },
 { id: 'noodle', label: 'Noodle' },
 { id: 'dessert', label: 'Dessert' },
 { id: 'drinks', label: 'Drinks' },
]

// Explicit dish classifications keep ingredient filtering independent of marketing text.
// Vege groups vegetable dishes; these tags are not allergen or dietary certifications.
const ingredientDishes = {
 drinks: ['milk-teas', 'matcha-jasmine-latte', 'iced-black-teas', 'iced-green-teas', 'honey-lemonade', 'fresh-squeezed-orange-juice'],
 dessert: ['chocolate-and-mochi-xiao-long-bao', 'red-bean-and-mochi-xiao-long-bao', 'sweet-taro-xiao-long-bao', 'sesame-and-mochi-xiao-long-bao', 'chocolate-buns', 'shaved-snow-with-fresh-mango'],
 rice: ['chicken-fried-rice', 'shrimp-fried-rice', 'pork-chop-fried-rice'],
 noodle: ['noodles-with-sesame-sauce', 'noodles-with-spicy-sauce', 'braised-beef-noodle-soup'],
 pork: ['kurobuta-pork-xiao-long-bao', 'shrimp-and-kurobuta-pork-dumplings', 'shrimp-and-kurobuta-pork-shao-mai', 'sweet-and-sour-pork-baby-back-ribs', 'hot-and-sour-soup-pork', 'pork-chop-fried-rice', 'shrimp-and-kurobuta-pork-pot-stickers', 'truffle-and-kurobuta-pork-xiao-long-bao', 'shrimp-and-kurobuta-pork-spicy-wontons'],
 beef: ['braised-beef-noodle-soup', 'black-pepper-beef-tenderloin'],
 chicken: ['chicken-dumplings', 'chicken-fried-rice', 'cod-dumplings'],
 seafood: ['shrimp-and-kurobuta-pork-dumplings', 'cod-dumplings', 'shrimp-and-kurobuta-pork-shao-mai', 'shrimp-fried-rice', 'shrimp-and-kurobuta-pork-pot-stickers', 'shrimp-and-kurobuta-pork-spicy-wontons'],
 vege: ['vegan-dumplings', 'cucumber-salad', 'seaweed-and-beancurd-salad', 'soy-noodle-salad', 'wood-ear-mushrooms', 'string-beans-with-garlic', 'bok-choy-with-scallion-infused-oil'],
}
export function getIngredientTags(id) {
 return ingredientFilters.filter(filter => ingredientDishes[filter.id].includes(id)).map(filter => filter.id)
}
