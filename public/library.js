import { snapshot, restore } from "./vault.js";

// Document zero is the base. A working résumé owns its job and review.
export function independent(resume) {
  const copy = structuredClone(resume);
  copy.posting = "";
  delete copy.review;
  return copy;
}

export function newLibrary(resume) {
  return { documents: [independent(resume), resume], active: 1 };
}

export function tailor(library, source, name) {
  const copy = independent(library.documents[source]);
  copy.name = name;
  if (!copy.original) copy.original = snapshot(copy, false).resume;
  library.active = library.documents.push(copy) - 1;
}

export function removeCopy(library, index) {
  if (
    !Number.isInteger(index) ||
    index < 1 ||
    index >= library.documents.length
  )
    throw new Error("Choose a working résumé to delete.");
  library.documents.splice(index, 1);
  if (library.active === index)
    library.active = Math.min(index, library.documents.length - 1);
  else if (library.active > index) library.active--;
}

export function saveLibrary({ documents, active }, jobs) {
  return {
    version: 2,
    jobs,
    active,
    documents: documents.map((resume, index) =>
      snapshot(resume, index > 0 && jobs),
    ),
  };
}

export function restoreLibrary(data) {
  if (!Object.hasOwn(data, "version")) return newLibrary(restore(data));
  const { documents, active, jobs } = data;
  if (
    data.version !== 2 ||
    typeof jobs !== "boolean" ||
    !Array.isArray(documents) ||
    !Number.isInteger(active) ||
    active < 0 ||
    active >= documents.length
  )
    throw new Error("Invalid résumé library.");
  return {
    active,
    documents: documents.map((item, index) =>
      restore({ ...item, jobs: index > 0 && jobs }),
    ),
  };
}
