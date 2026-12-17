// The person screen, mounted above the tabs so a person opened from Home keeps
// Home selected in the nav and back returns to Home. Pushing /contacts/<id>
// instead would switch to the People tab and leave the person on its stack.
export { default } from "../(tabs)/contacts/[id]";
