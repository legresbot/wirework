Feature: A personal view stays within what the page gives me
  My own view arranges the widgets of the page: other places, fewer of
  them, my own titles. It brings none of its own. A view that does — one
  written by hand into what is stored, or sent to me as a file — could put
  a control over a value the page only shows, or hold a button that only
  another role is given (doc/ADR/0019-security.md). Such a widget is not
  shown: its place says so, the rest of the view works, and I take it out
  with Edit layout. A file with one is not imported at all.

  Scenario: A control put over the session's roles is not shown, and I can take it out
    # The page shows the roles in an echo, inside the card "Session on a CSS grid".
    Given my saved views are:
      """
      {
        "pages": {
          "flexlayout": {
            "view": "mine",
            "templates": {
              "mine": {
                "engine": "flex-rows",
                "rows": [
                  {
                    "cells": [
                      { "id": "roles", "widget": "antd-multi-select", "model": "widgets.flexlayout.sessionRoles", "template": "default" }
                    ]
                  },
                  {
                    "cells": [
                      { "id": "card-session", "widget": "antd-card", "model": "widgets.flexlayout.session", "template": "default" }
                    ]
                  }
                ]
              }
            },
            "cells": { "roles": { "settings": { "default": { "options": [{ "value": "admin" }] } } } }
          }
        }
      }
      """
    When I open the "flexlayout" page
    And the server has had time to answer
    Then the page uses the "mine" view, which is "Personal"
    And the cell "roles" shows the problem "in your own view only"
    And the container "card-session" holds the cells "label-session-name, tag-session-title, echo-session-roles"
    When I edit the page
    And I remove the cell "roles"
    And I save the page
    Then the page has 1 cell

  Scenario: The same inside a card of the page
    Given my saved views are:
      """
      {
        "pages": {
          "flexlayout": {
            "cells": {
              "card-session": {
                "settings": {
                  "default": {
                    "content": {
                      "engine": "flex-rows",
                      "rows": [
                        {
                          "cells": [
                            { "id": "echo-session-roles", "widget": "antd-multi-select", "model": "widgets.flexlayout.sessionRoles", "template": "default" }
                          ]
                        },
                        {
                          "cells": [
                            { "id": "label-session-name", "widget": "antd-label", "model": "widgets.flexlayout.sessionName", "template": "default" }
                          ]
                        }
                      ]
                    }
                  }
                }
              }
            }
          }
        }
      }
      """
    When I open the "flexlayout" page
    And the server has had time to answer
    Then the cell "echo-session-roles" shows the problem "in your own view only"
    And the container "card-session" holds the cells "label-session-name"

  Scenario: Another role's template of a card is not mine to choose
    Given my saved views are:
      """
      { "pages": { "roles": { "cells": { "card-roles": { "view": "admin" } } } } }
      """
    When I open the "roles" page
    And the server has had time to answer
    Then the container "card-roles" holds the cells "input-note, label-how"
    When I sign in as "admin"
    Then the container "card-roles" holds the cells "input-note, button-approve, echo-approval, label-how"

  Scenario: A view file that brings a widget of its own is not imported
    # The administrator's button, in a view a colleague sent.
    Given I open the "settings" page
    When I import the view:
      """
      {
        "kind": "wirework-page-view",
        "version": 1,
        "page": "settings",
        "name": "tidy",
        "template": {
          "engine": "flex-rows",
          "rows": [
            {
              "cells": [
                { "id": "button-reset-settings", "widget": "antd-button", "model": "widgets.settings.resetAll", "template": "default" }
              ]
            }
          ]
        }
      }
      """
    Then the view panel says "button-reset-settings"
    And the page uses the "default" view, which is "Shared"
