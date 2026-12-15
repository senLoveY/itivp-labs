'use strict';

module.exports = {
  async up(query, Sequelize) {
    await query.sequelize.transaction(async transaction => {
      const options = { transaction };
      await query.addColumn('Users', 'emailVerifiedAt', { type: Sequelize.DATE }, options);
      await query.addColumn('Users', 'emailTwoFactor', {
        type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false
      }, options);
      await query.addColumn('Users', 'sessionVersion', {
        type: Sequelize.INTEGER, allowNull: false, defaultValue: 0
      }, options);
      await query.addColumn('Users', 'emailChallenges', {
        type: Sequelize.JSONB, allowNull: false, defaultValue: {}
      }, options);
    });
  },

  async down(query) {
    await query.sequelize.transaction(async transaction => {
      for (const column of ['emailChallenges', 'sessionVersion', 'emailTwoFactor', 'emailVerifiedAt']) {
        await query.removeColumn('Users', column, { transaction });
      }
    });
  }
};
