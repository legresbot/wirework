/** The pieces of the page "applications" — the only place they are named: imports and one list. */
import { definePieces } from "@wirework/engine";
import applicationsLoad from "./actions/applications-load";

export default definePieces({ page: "applications", pieces: [applicationsLoad] });
