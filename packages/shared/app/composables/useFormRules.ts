export function addItemFormRules() {
  return {
    name: (val: string) => val.length > 1 || val === '' || 'Minimum 2 characters required',
    required: (val: string) => Boolean(val) || 'Field is required',
    price: (val: number) => val > 0 || 'Price must be greater than 0',
    qty_in_store: (val: number) => val > 0 || 'Quantity in store must be greater than 0',
    category: (val: number) =>
      (val !== undefined && val !== null) || 'Select a category applicable to this item',
    subCategory: (val: number) =>
      (val !== undefined && val !== null) || 'Select a sub-category applicable to this item',
    groupCategory: (val: number) =>
      (val !== undefined && val !== null) || 'Select a group-category applicable to this item',
    editor: (val: string) => {
      // Clean the text ONLY during the validation check
      const cleaned = val ? val.replace('<br>', '').trim() : ''
      // oxlint-disable-next-line no-implicit-coercion
      return !!cleaned || 'This field is required'
    }
  }
}
