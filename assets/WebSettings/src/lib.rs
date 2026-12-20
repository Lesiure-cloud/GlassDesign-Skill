// A small standalone JS binding for two Leptos controls. No changes to glass-web.
use glass_design::prelude::{Slider, Switch};
use js_sys::Function;
use leptos::mount::{mount_to, UnmountHandle};
use leptos::prelude::*;
use send_wrapper::SendWrapper;
use wasm_bindgen::prelude::*;
use web_sys::HtmlElement;

#[derive(Clone, Copy, Default)]
struct State {
    value: f64,
    min: f64,
    max: f64,
    step: f64,
    disabled: bool,
}

#[wasm_bindgen]
pub struct Control {
    state: RwSignal<State>,
    view: Option<UnmountHandle<<AnyView as Render>::State>>,
    owner: Owner,
}

impl Drop for Control {
    fn drop(&mut self) {
        drop(self.view.take());
        self.owner.cleanup();
    }
}

#[wasm_bindgen]
impl Control {
    pub fn update(&self, value: f64, min: f64, max: f64, step: f64, disabled: bool) {
        self.state.set(State {
            value,
            min,
            max,
            step,
            disabled,
        });
    }
}

#[wasm_bindgen]
pub fn mount_control(host: HtmlElement, label: String, toggle: bool, notify: Function) -> Control {
    let owner = Owner::new();
    let state = owner.with(|| {
        RwSignal::new(State {
            max: 100.,
            step: 1.,
            ..State::default()
        })
    });
    let notify = SendWrapper::new(notify);
    let commit = Callback::new(move |next: f64| {
        if !state.get_untracked().disabled {
            state.update(|s| s.value = next);
            // The JS bridge only queues the host callback here.
            let _ = notify.call1(&JsValue::UNDEFINED, &JsValue::from_f64(next));
        }
    });
    let view = owner.with(|| mount_to(host, move || {
        if toggle {
            view! {
                <Switch label=label checked=Signal::derive(move || state.get().value != 0.)
                    on_change=Callback::new(move |checked: bool| commit.run(if checked { 1. } else { 0. })) />
            }.into_any()
        } else {
            view! {
                <Slider label=label value=Signal::derive(move || state.get().value)
                    min=Signal::derive(move || state.get().min)
                    max=Signal::derive(move || state.get().max)
                    step=Signal::derive(move || state.get().step)
                    disabled=Signal::derive(move || state.get().disabled)
                    on_change=commit />
            }.into_any()
        }
    }));
    Control {
        state,
        view: Some(view),
        owner,
    }
}
