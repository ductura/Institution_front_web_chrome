"use strict";

// Older dependencies call require("nanoid")(size); the current release exports { nanoid }.
const { nanoid } = require("nanoid");

module.exports = (size) => nanoid(size);
