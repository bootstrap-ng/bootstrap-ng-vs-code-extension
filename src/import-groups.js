"use strict";

const groups = require("./data/import-groups.json");

const membersByGroup = new Map(Object.entries(groups));

function membersOf(name) {
  return membersByGroup.get(name) ?? [];
}

function coveredByListedGroups(imported, listed) {
  const covered = new Set();

  for (const [importName, localName] of imported) {
    if (!listed.has(localName)) {
      continue;
    }

    for (const member of membersOf(importName)) {
      covered.add(member);
    }
  }

  return covered;
}

module.exports = {
  coveredByListedGroups,
  membersOf,
};
