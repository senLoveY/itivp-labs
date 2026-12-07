export function favoritesReducer(state, action) {
  switch (action.type) {
    case 'ADD_FAVORITE':
      if (!Number.isInteger(action.id) || action.id <= 0 || action.id > 2147483647 || state.includes(action.id)) return state;
      return [action.id, ...state];
    case 'REMOVE_FAVORITE':
      return state.includes(action.id) ? state.filter(id => id !== action.id) : state;
    case 'CLEAR_FAVORITES':
      return state.length ? [] : state;
    default:
      return state;
  }
}
