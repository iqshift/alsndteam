const params = new URLSearchParams(window.location.search);
const requestedView = params.get('governorateView');
if (requestedView) {
  sessionStorage.setItem('governorate_view', requestedView);
  sessionStorage.setItem('selected_governorate_id', requestedView);
}

export const governorateView = sessionStorage.getItem('governorate_view');

export function openGovernorateView(id: string) {
  window.open(`/orders?governorateView=${encodeURIComponent(id)}`, '_blank', 'noopener,noreferrer');
}
