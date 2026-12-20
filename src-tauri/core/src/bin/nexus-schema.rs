//! Prints the data format (database schema version) this NEXUS uses. The build workflow puts it
//! in each release's notes, so that a roll-back can tell whether an earlier version can open the data.
fn main() {
    println!("{}", nexus_core::migrations::LATEST);
}
